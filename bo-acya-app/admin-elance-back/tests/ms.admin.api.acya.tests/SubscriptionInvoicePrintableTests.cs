using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.admin.api.acya.common.Enums;
using ms.admin.api.acya.Controllers;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.infrastructure;
using Xunit;

namespace ms.admin.api.acya.tests
{
    public class SubscriptionInvoicePrintableTests
    {
        private static MasterDbContext CreateInMemoryContext()
        {
            var options = new DbContextOptionsBuilder<MasterDbContext>()
                .UseInMemoryDatabase($"PrintableInvoiceDb_{Guid.NewGuid():N}")
                .Options;
            return new MasterDbContext(options);
        }

        [Fact]
        public async Task GetPrintableInvoice_UnconfiguredIssuer_PreservesExactAmountsAndFlagsMissingConfig()
        {
            await using var context = CreateInMemoryContext();
            var tenant = new MasterEnterprise
            {
                Id = 10,
                Name = "Socobois SARL",
                Slug = "socobois",
                Email = "contact@socobois.tn",
                Phone = "+216 71 000 111",
                Plan = TenantPlan.Pro,
                Status = TenantStatus.Active,
                IsActive = true,
                SchemaName = "tenant_socobois",
                ConnectionString = "Host=localhost;",
                IsSalingWood = true,
                IsManagingProduction = true,
                Notes = "{\"matriculeFiscal\":\"1234567/A/M/000\",\"siegeAddress\":\"Zone Industrielle Charguia, Tunis\",\"commercialRegister\":\"B0123452020\"}"
            };
            await context.Enterprises.AddAsync(tenant);

            var sub = new TenantSubscription
            {
                Id = 1,
                TenantId = 10,
                Plan = TenantPlan.Pro,
                Status = SubscriptionStatuses.Active,
                StartDate = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc),
                EndDate = new DateTime(2027, 1, 1, 0, 0, 0, DateTimeKind.Utc),
                Price = 299.500m,
                CreatedAt = DateTime.UtcNow
            };
            await context.TenantSubscriptions.AddAsync(sub);

            var inv = new TenantInvoice
            {
                Id = 101,
                TenantId = 10,
                InvoiceNumber = "INV-2026-0001",
                Amount = 299.500m,
                Currency = "TND",
                Status = InvoiceStatuses.PartiallyPaid,
                BillingDate = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc),
                DueDate = new DateTime(2026, 1, 31, 0, 0, 0, DateTimeKind.Utc),
                CreatedAt = DateTime.UtcNow
            };
            await context.TenantInvoices.AddAsync(inv);

            await context.TenantPayments.AddAsync(new TenantPayment
            {
                Id = 501,
                TenantId = 10,
                InvoiceId = 101,
                Amount = 100.250m,
                PaymentDate = new DateTime(2026, 1, 5, 0, 0, 0, DateTimeKind.Utc),
                PaymentMethod = "WireTransfer",
                TransactionId = "VIR-001",
                Status = "Completed",
                CreatedAt = DateTime.UtcNow
            });
            await context.SaveChangesAsync();

            var controller = new BillingController(context);
            var actionResult = await controller.GetPrintableInvoice(10, 101);

            var ok = Assert.IsType<OkObjectResult>(actionResult);
            var dto = Assert.IsType<PrintableSubscriptionInvoiceDto>(ok.Value);

            Assert.Equal("INV-2026-0001", dto.InvoiceNumber);
            Assert.Equal("TND", dto.Currency);
            Assert.Equal(299.500m, dto.TotalTTC);
            Assert.Equal(299.500m, dto.TotalHT);
            Assert.Null(dto.VatRatePercent);
            Assert.Null(dto.VatAmount);
            Assert.Equal(100.250m, dto.PaidAmount);
            Assert.Equal(199.250m, dto.RemainingBalance);

            // Verify no fabricated issuer details
            Assert.Null(dto.Issuer.CompanyName);
            Assert.Null(dto.Issuer.MatriculeFiscal);
            Assert.Contains("Matricule Fiscal", dto.MissingIssuerFields);
            Assert.Contains("Taux de TVA applicable", dto.MissingIssuerFields);

            // Verify customer statutory fields & active modules
            Assert.Equal("1234567/A/M/000", dto.Customer.MatriculeFiscal);
            Assert.Equal("Zone Industrielle Charguia, Tunis", dto.Customer.Address);
            Assert.Equal("B0123452020", dto.Customer.CommercialRegister);
            Assert.Contains("Gestion du bois", dto.Customer.ActiveModules);
            Assert.Contains("Gestion de production", dto.Customer.ActiveModules);
        }

        [Fact]
        public async Task GetPrintableInvoice_ConfiguredVat19_PreservesExactTotalTTCWithZeroDrift()
        {
            await using var context = CreateInMemoryContext();
            await context.Enterprises.AddAsync(new MasterEnterprise
            {
                Id = 20,
                Name = "Menuiserie Atlas",
                Slug = "atlas",
                Plan = TenantPlan.Starter,
                Status = TenantStatus.Active,
                IsActive = true,
                SchemaName = "tenant_atlas",
                ConnectionString = "Host=localhost;"
            });
            await context.TenantInvoices.AddAsync(new TenantInvoice
            {
                Id = 202,
                TenantId = 20,
                InvoiceNumber = "INV-2026-0002",
                Amount = 119.000m,
                Currency = "TND",
                Status = InvoiceStatuses.Unpaid,
                BillingDate = DateTime.UtcNow,
                DueDate = DateTime.UtcNow.AddDays(30),
                CreatedAt = DateTime.UtcNow
            });
            await context.SaveChangesAsync();

            var controller = new BillingController(context);
            var updateRes = await controller.UpdateIssuerProfile(new BillingIssuerProfileDto
            {
                CompanyName = "ACYA SUARL",
                Address = "Tunis, Tunisie",
                MatriculeFiscal = "0000000/A/M/000",
                Email = "billing@acya.site",
                BankRib = "12 345 6789012345678 90",
                VatRatePercent = 19m,
                PaymentTerms = "Paiement à 30 jours"
            });
            Assert.IsType<OkObjectResult>(updateRes);

            var res = await controller.GetPrintableInvoice(20, 202);
            var ok = Assert.IsType<OkObjectResult>(res);
            var dto = Assert.IsType<PrintableSubscriptionInvoiceDto>(ok.Value);

            Assert.Equal(119.000m, dto.TotalTTC);
            Assert.Equal(19m, dto.VatRatePercent);
            Assert.Equal(100.000m, dto.TotalHT);
            Assert.Equal(19.000m, dto.VatAmount);
            Assert.Equal(dto.TotalTTC, dto.TotalHT + dto.VatAmount!.Value);
            Assert.Empty(dto.MissingIssuerFields);
        }

        [Fact]
        public async Task GetPrintableInvoice_CrossTenantAccess_ReturnsNotFound()
        {
            await using var context = CreateInMemoryContext();
            await context.Enterprises.AddRangeAsync(
                new MasterEnterprise { Id = 1, Name = "Tenant A", Slug = "tenant-a", SchemaName = "tenant_a", ConnectionString = "Host=localhost;" },
                new MasterEnterprise { Id = 2, Name = "Tenant B", Slug = "tenant-b", SchemaName = "tenant_b", ConnectionString = "Host=localhost;" }
            );
            await context.TenantInvoices.AddAsync(new TenantInvoice
            {
                Id = 999,
                TenantId = 1,
                InvoiceNumber = "INV-SECRET-1",
                Amount = 500.000m,
                Currency = "TND",
                Status = InvoiceStatuses.Unpaid,
                BillingDate = DateTime.UtcNow,
                DueDate = DateTime.UtcNow.AddDays(15),
                CreatedAt = DateTime.UtcNow
            });
            await context.SaveChangesAsync();

            var controller = new BillingController(context);

            // Tenant B requesting Tenant A's invoice must be denied (404)
            var crossResult = await controller.GetPrintableInvoice(2, 999);
            Assert.IsType<NotFoundObjectResult>(crossResult);

            // Tenant A requesting its own invoice succeeds
            var ownResult = await controller.GetPrintableInvoice(1, 999);
            Assert.IsType<OkObjectResult>(ownResult);
        }

        [Fact]
        public async Task UpdateIssuerProfile_RejectsInvalidVatRate()
        {
            await using var context = CreateInMemoryContext();
            var controller = new BillingController(context);

            var badNegative = await controller.UpdateIssuerProfile(new BillingIssuerProfileDto { VatRatePercent = -1m });
            Assert.IsType<BadRequestObjectResult>(badNegative);

            var badOver = await controller.UpdateIssuerProfile(new BillingIssuerProfileDto { VatRatePercent = 120m });
            Assert.IsType<BadRequestObjectResult>(badOver);
        }
    }
}
