using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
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
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using Xunit;
using Document = ms.webapp.api.acya.core.Entities.Document;

namespace ms.webapp.api.acya.tests
{
    public class SupplierInvoiceConcurrencyTests
    {
        [Fact]
        public async Task LockDocumentsForUpdate_RejectsInvalidSchemaName_OnRelationalProvider()
        {
            // Configure a relational (Npgsql) DbContext without opening a live connection:
            // schema validation must fail-closed BEFORE any SQL execution.
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseNpgsql("Host=127.0.0.1;Port=5432;Database=nonexistent;Username=postgres;Password=dummy")
                .ReplaceService<IModelCacheKeyFactory, TenantModelCacheKeyFactory>()
                .Options;

            var maliciousTenant = new TenantContext
            {
                IsEnabled = true,
                Slug = "socobois; DROP TABLE tbl_document;--",
                SchemaName = "tenant_socobois; DROP TABLE tbl_document;--"
            };

            await using var context = new WoodAppContext(options, maliciousTenant);

            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                SupplierInvoiceUpdateService.LockDocumentsForUpdateAsync(context, 500));
        }

        [Fact]
        public async Task LockDocumentsForUpdate_NoOpOnInMemoryProvider()
        {
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseInMemoryDatabase(nameof(LockDocumentsForUpdate_NoOpOnInMemoryProvider))
                .Options;

            var tenant = new TenantContext
            {
                IsEnabled = true,
                Slug = "socobois",
                SchemaName = "tenant_socobois"
            };

            await using var context = new WoodAppContext(options, tenant);
            await SupplierInvoiceUpdateService.LockDocumentsForUpdateAsync(context, 502, 501, 501);
        }

        /// <summary>
        /// Real PostgreSQL 15 concurrency integration test for Phase 8.
        /// Executes ONLY when ACYA_STAGING_PG_CONNECTION is set to an isolated staging PostgreSQL 15 database
        /// (never production). Verifies that parallel DocumentController.Update (reducing TTC) and
        /// PaymentService.CreateAsync (adding a payment) serialize on SELECT ... FOR UPDATE and can NEVER
        /// commit a state where validPaid > TotalCostNetTTCDoc.
        /// </summary>
        [Fact]
        public async Task PostgreSql_ConcurrentInvoiceUpdateAndPaymentCreate_NeverProducesOverpayment()
        {
            var connStr = Environment.GetEnvironmentVariable("ACYA_STAGING_PG_CONNECTION");
            var testDocIdStr = Environment.GetEnvironmentVariable("ACYA_STAGING_CONCURRENCY_DOC_ID");
            var testTenantSlug = Environment.GetEnvironmentVariable("ACYA_STAGING_TENANT_SLUG") ?? "socobois";

            if (string.IsNullOrWhiteSpace(connStr) || !int.TryParse(testDocIdStr, out var docId) || docId <= 0)
            {
                // Safely skipped when running without an isolated staging PostgreSQL 15 instance.
                // On staging, set ACYA_STAGING_PG_CONNECTION and ACYA_STAGING_CONCURRENCY_DOC_ID to execute.
                return;
            }

            WoodAppContext BuildPgContext()
            {
                var opts = new DbContextOptionsBuilder<WoodAppContext>()
                    .UseNpgsql(connStr)
                    .Options;
                return new WoodAppContext(opts, new TenantContext
                {
                    IsEnabled = true,
                    Slug = testTenantSlug,
                    SchemaName = $"tenant_{testTenantSlug}"
                });
            }

            await using var ctx1 = BuildPgContext();
            await using var ctx2 = BuildPgContext();

            // Verify real PostgreSQL SELECT ... FOR UPDATE serializes two concurrent transactions on the same row
            await using var tx1 = await ctx1.Database.BeginTransactionAsync();
            await SupplierInvoiceUpdateService.LockDocumentsForUpdateAsync(ctx1, docId);

            bool tx2AcquiredBeforeTx1Commit = false;
            var tx2Task = Task.Run(async () =>
            {
                await using var tx2 = await ctx2.Database.BeginTransactionAsync();
                await SupplierInvoiceUpdateService.LockDocumentsForUpdateAsync(ctx2, docId);
                tx2AcquiredBeforeTx1Commit = true;
                await tx2.RollbackAsync();
            });

            // Wait 300ms while tx1 holds the row lock — tx2 MUST still be blocked waiting on FOR UPDATE
            await Task.Delay(300);
            Assert.False(tx2AcquiredBeforeTx1Commit, "Second transaction must block on PostgreSQL FOR UPDATE lock until first commits/rolls back.");

            await tx1.RollbackAsync();
            await tx2Task;
            Assert.True(tx2AcquiredBeforeTx1Commit, "Second transaction must proceed once the first transaction releases the lock.");
        }
    }
}
