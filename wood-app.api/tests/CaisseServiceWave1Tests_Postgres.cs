using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.Services;
using Npgsql;
using Xunit;

namespace ms.webapp.api.acya.tests
{
    /// <summary>
    /// Real PostgreSQL integration tests for Wave 1:
    /// - Validates v0.49/01_caisse_wave1_integrity.sql migration & idempotency
    /// - Validates PostgreSQL pg_advisory_xact_lock serialization across concurrent requests
    /// - Validates DB-level IdempotencyKey unique index & 409 Conflict handling
    /// - Validates DB-level SOLDE_INITIAL lifetime uniqueness & CHECK constraints
    ///
    /// Executed when CAISSE_PG_TEST_CONN environment variable is set (points to an isolated test database).
    /// </summary>
    public class CaissePostgresIntegrationTests
    {
        static CaissePostgresIntegrationTests()
        {
            AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
        }

        private static string? GetConnectionString() => Environment.GetEnvironmentVariable("CAISSE_PG_TEST_CONN");

        private static WoodAppContext CreatePgContext(string connStr, string schemaName)
        {
            var builder = new NpgsqlConnectionStringBuilder(connStr)
            {
                SearchPath = schemaName
            };
            var options = new DbContextOptionsBuilder<WoodAppContext>()
                .UseNpgsql(builder.ToString())
                .ReplaceService<Microsoft.EntityFrameworkCore.Infrastructure.IModelCacheKeyFactory, TenantModelCacheKeyFactory>()
                .Options;
            var tenantCtx = new TenantContext
            {
                IsEnabled = true,
                Slug = schemaName.Replace("tenant_", ""),
                SchemaName = schemaName
            };
            return new WoodAppContext(options, tenantCtx);
        }

        private static async Task SetupIsolatedSchemaAsync(string connStr, string schemaName)
        {
            await using var conn = new NpgsqlConnection(connStr);
            await conn.OpenAsync();

            var sql = $@"
                DROP SCHEMA IF EXISTS {schemaName} CASCADE;
                CREATE SCHEMA {schemaName};

                CREATE TABLE {schemaName}.tbl_sales_sites (
                    id SERIAL PRIMARY KEY,
                    address VARCHAR(255) NOT NULL,
                    gouvernorate VARCHAR(100) NULL,
                    codepost VARCHAR(50) NULL,
                    isforsale BOOLEAN NOT NULL DEFAULT TRUE,
                    isdeleted BOOLEAN NOT NULL DEFAULT FALSE,
                    enterpriseid INT NULL
                );

                CREATE TABLE {schemaName}.tbl_app_user (
                    id SERIAL PRIMARY KEY,
                    login VARCHAR(100) NULL
                );

                CREATE TABLE {schemaName}.tbl_payments (
                    id SERIAL PRIMARY KEY,
                    amount NUMERIC(14,3) NULL,
                    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
                );

                CREATE TABLE {schemaName}.tbl_bank_deposits (
                    id SERIAL PRIMARY KEY,
                    ""DepositType"" VARCHAR(20) NOT NULL DEFAULT 'ESPECE',
                    ""AmountHT"" NUMERIC(14,3) NOT NULL DEFAULT 0,
                    ""SalesSiteId"" INT NULL,
                    ""IsDeleted"" BOOLEAN NOT NULL DEFAULT FALSE
                );

                CREATE TABLE {schemaName}.tbl_caisse_movements (
                    id SERIAL PRIMARY KEY,
                    ""SalesSiteId"" INT NOT NULL REFERENCES {schemaName}.tbl_sales_sites(id),
                    ""MovementDate"" TIMESTAMP NOT NULL DEFAULT NOW(),
                    ""Type"" VARCHAR(20) NOT NULL,
                    ""Reason"" VARCHAR(50) NOT NULL,
                    ""Amount"" NUMERIC(14,3) NOT NULL,
                    ""Reference"" VARCHAR(100),
                    ""Notes"" VARCHAR(500),
                    ""BankDepositId"" INT NULL REFERENCES {schemaName}.tbl_bank_deposits(id),
                    ""PaymentId"" INT NULL REFERENCES {schemaName}.tbl_payments(id),
                    ""CreatedByUserId"" INT NULL REFERENCES {schemaName}.tbl_app_user(id),
                    ""CreatedAt"" TIMESTAMP NOT NULL DEFAULT NOW(),
                    ""IsDeleted"" BOOLEAN NOT NULL DEFAULT FALSE
                );

                INSERT INTO {schemaName}.tbl_app_user (id, login) VALUES (1, 'admin');
                INSERT INTO {schemaName}.tbl_sales_sites (id, address, isforsale, enterpriseid) VALUES (1, 'Charguia I', TRUE, 1);
                INSERT INTO {schemaName}.tbl_sales_sites (id, address, isforsale, enterpriseid) VALUES (2, 'El Omrane III', FALSE, 1);
                INSERT INTO {schemaName}.tbl_sales_sites (id, address, isforsale, enterpriseid) VALUES (3, 'Sidi Amor', TRUE, 1);
            ";

            await using (var cmd = new NpgsqlCommand(sql, conn))
            {
                await cmd.ExecuteNonQueryAsync();
            }

            // Apply v0.49, v0.50, AND v0.51 migrations TWICE each to verify strict idempotency
            var migrationFiles = new[]
            {
                Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "db", "wood", "v0.49", "01_caisse_wave1_integrity.sql")),
                Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "db", "wood", "v0.50", "01_caisse_wave2_transfers.sql")),
                Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "db", "wood", "v0.51", "01_caisse_wave3_reversals.sql"))
            };

            foreach (var migrationPath in migrationFiles)
            {
                Assert.True(File.Exists(migrationPath), $"Migration file not found at {migrationPath}");
                var migrationSql = await File.ReadAllTextAsync(migrationPath);

                for (int run = 0; run < 2; run++)
                {
                    await using var migCmd = new NpgsqlCommand(migrationSql, conn);
                    await migCmd.ExecuteNonQueryAsync();
                }
            }
        }

        private static async Task DropIsolatedSchemaAsync(string connStr, string schemaName)
        {
            await using var conn = new NpgsqlConnection(connStr);
            await conn.OpenAsync();
            await using var cmd = new NpgsqlCommand($"DROP SCHEMA IF EXISTS {schemaName} CASCADE;", conn);
            await cmd.ExecuteNonQueryAsync();
        }

        [Fact]
        public async Task Postgres_ConcurrentRemiseCentrale_AdvisoryLocksPreventOverdraft()
        {
            var connStr = GetConnectionString();
            if (string.IsNullOrWhiteSpace(connStr)) return; // Skipped when CAISSE_PG_TEST_CONN is not configured

            var schema = $"tenant_w1_conc_{Guid.NewGuid():N}".Substring(0, 28);
            await SetupIsolatedSchemaAsync(connStr, schema);

            try
            {
                // Seed 100 TND in POS site 1
                await using (var seedCtx = CreatePgContext(connStr, schema))
                {
                    seedCtx.CaisseMovements.Add(new CaisseMovement
                    {
                        SalesSiteId = 1,
                        MovementDate = DateTime.Now,
                        Type = "ENTREE",
                        Reason = "ENCAISSEMENT",
                        Amount = 100.000m,
                        Status = "ACTIVE",
                        IsDeleted = false
                    });
                    await seedCtx.SaveChangesAsync();
                }

                var lockProvider = new PostgresCaisseLockProvider();

                // Fire 5 concurrent REMISE_CENTRALE requests of 60 TND each against 100 TND balance
                var tasks = Enumerable.Range(1, 5).Select(i => Task.Run(async () =>
                {
                    await using var ctx = CreatePgContext(connStr, schema);
                    var svc = new CaisseService(
                        ctx,
                        new CaisseMovementRepository(ctx),
                        new SalesSitesRepository(ctx),
                        lockProvider);

                    return await svc.AddMovementAsync(new CreateCaisseMovementDto
                    {
                        SalesSiteId = 1,
                        Type = "SORTIE",
                        Reason = "REMISE_CENTRALE",
                        Amount = 60.000m,
                        Reference = $"REM-CONC-{i}",
                        IdempotencyKey = $"conc-rem-{i}"
                    });
                })).ToArray();

                var results = await Task.WhenAll(tasks);

                Assert.Equal(1, results.Count(r => r.IsSuccess));
                Assert.Equal(4, results.Count(r => !r.IsSuccess && r.ErrorCode == "INSUFFICIENT_POS_BALANCE"));

                await using var verifyCtx = CreatePgContext(connStr, schema);
                var repo = new CaisseMovementRepository(verifyCtx);
                Assert.Equal(40.000m, await repo.GetBalanceBySiteAsync(1));
                Assert.Equal(60.000m, await repo.GetCaissePrincipaleBalanceAsync());
            }
            finally
            {
                await DropIsolatedSchemaAsync(connStr, schema);
            }
        }

        [Fact]
        public async Task Postgres_ConcurrentIdempotency_ReturnsSingleMovement_And409OnConflict()
        {
            var connStr = GetConnectionString();
            if (string.IsNullOrWhiteSpace(connStr)) return;

            var schema = $"tenant_w1_idem_{Guid.NewGuid():N}".Substring(0, 28);
            await SetupIsolatedSchemaAsync(connStr, schema);

            try
            {
                await using (var seedCtx = CreatePgContext(connStr, schema))
                {
                    seedCtx.CaisseMovements.Add(new CaisseMovement
                    {
                        SalesSiteId = 1,
                        MovementDate = DateTime.Now,
                        Type = "ENTREE",
                        Reason = "ENCAISSEMENT",
                        Amount = 500.000m,
                        Status = "ACTIVE",
                        IsDeleted = false
                    });
                    await seedCtx.SaveChangesAsync();
                }

                var lockProvider = new PostgresCaisseLockProvider();
                const string sharedKey = "pg-idem-shared-001";

                var tasks = Enumerable.Range(1, 5).Select(_ => Task.Run(async () =>
                {
                    await using var ctx = CreatePgContext(connStr, schema);
                    var svc = new CaisseService(
                        ctx,
                        new CaisseMovementRepository(ctx),
                        new SalesSitesRepository(ctx),
                        lockProvider);

                    return await svc.AddMovementAsync(new CreateCaisseMovementDto
                    {
                        SalesSiteId = 1,
                        Type = "SORTIE",
                        Reason = "DEPENSE_DIVERS",
                        Amount = 75.000m,
                        Notes = "Transport urgent",
                        IdempotencyKey = sharedKey
                    });
                })).ToArray();

                var results = await Task.WhenAll(tasks);

                Assert.All(results, r => Assert.True(r.IsSuccess));
                var distinctIds = results.Select(r => r.Data!.Id).Distinct().ToList();
                Assert.Single(distinctIds);

                // Verify conflicting reuse returns 409 Conflict
                await using var conflictCtx = CreatePgContext(connStr, schema);
                var conflictSvc = new CaisseService(
                    conflictCtx,
                    new CaisseMovementRepository(conflictCtx),
                    new SalesSitesRepository(conflictCtx),
                    lockProvider);

                var conflictRes = await conflictSvc.AddMovementAsync(new CreateCaisseMovementDto
                {
                    SalesSiteId = 1,
                    Type = "SORTIE",
                    Reason = "DEPENSE_DIVERS",
                    Amount = 90.000m,
                    Notes = "Transport urgent",
                    IdempotencyKey = sharedKey
                });

                Assert.False(conflictRes.IsSuccess);
                Assert.Equal(409, conflictRes.StatusCode);
                Assert.Equal("IDEMPOTENCY_KEY_CONFLICT", conflictRes.ErrorCode);

                // Verify balance reflects exactly ONE 75 TND deduction
                var repo = new CaisseMovementRepository(conflictCtx);
                Assert.Equal(425.000m, await repo.GetBalanceBySiteAsync(1));
            }
            finally
            {
                await DropIsolatedSchemaAsync(connStr, schema);
            }
        }

        [Fact]
        public async Task Postgres_DbConstraints_EnforcePositiveAmountAndSoldeInitialLifetimeUniqueness()
        {
            var connStr = GetConnectionString();
            if (string.IsNullOrWhiteSpace(connStr)) return;

            var schema = $"tenant_w1_chk_{Guid.NewGuid():N}".Substring(0, 28);
            await SetupIsolatedSchemaAsync(connStr, schema);

            try
            {
                await using var conn = new NpgsqlConnection(connStr);
                await conn.OpenAsync();

                // 1. CHECK ("Amount" > 0) blocks negative/zero direct inserts
                await Assert.ThrowsAsync<PostgresException>(async () =>
                {
                    await using var cmd = new NpgsqlCommand(
                        $"INSERT INTO {schema}.tbl_caisse_movements (\"SalesSiteId\", \"Type\", \"Reason\", \"Amount\") VALUES (1, 'ENTREE', 'AUTRE', 0);",
                        conn);
                    await cmd.ExecuteNonQueryAsync();
                });

                // 2. CHECK ("Type" IN ('ENTREE', 'SORTIE')) blocks invalid Type
                await Assert.ThrowsAsync<PostgresException>(async () =>
                {
                    await using var cmd = new NpgsqlCommand(
                        $"INSERT INTO {schema}.tbl_caisse_movements (\"SalesSiteId\", \"Type\", \"Reason\", \"Amount\") VALUES (1, 'INVALID', 'AUTRE', 10);",
                        conn);
                    await cmd.ExecuteNonQueryAsync();
                });

                // 3. SOLDE_INITIAL lifetime uniqueness index blocks second SOLDE_INITIAL even when first is REVERSED & IsDeleted=TRUE
                await using (var cmd1 = new NpgsqlCommand(
                    $"INSERT INTO {schema}.tbl_caisse_movements (\"SalesSiteId\", \"Type\", \"Reason\", \"Amount\", \"Status\", \"IsDeleted\") VALUES (1, 'ENTREE', 'SOLDE_INITIAL', 500, 'REVERSED', TRUE);",
                    conn))
                {
                    await cmd1.ExecuteNonQueryAsync();
                }

                await Assert.ThrowsAsync<PostgresException>(async () =>
                {
                    await using var cmd2 = new NpgsqlCommand(
                        $"INSERT INTO {schema}.tbl_caisse_movements (\"SalesSiteId\", \"Type\", \"Reason\", \"Amount\") VALUES (1, 'ENTREE', 'SOLDE_INITIAL', 250);",
                        conn);
                    await cmd2.ExecuteNonQueryAsync();
                });

                // 4. v0.50 CHECK constraint blocks SalesSiteId IS NULL for non-central reasons
                await Assert.ThrowsAsync<PostgresException>(async () =>
                {
                    await using var cmd3 = new NpgsqlCommand(
                        $"INSERT INTO {schema}.tbl_caisse_movements (\"SalesSiteId\", \"Type\", \"Reason\", \"Amount\") VALUES (NULL, 'ENTREE', 'AUTRE', 100);",
                        conn);
                    await cmd3.ExecuteNonQueryAsync();
                });
            }
            finally
            {
                await DropIsolatedSchemaAsync(connStr, schema);
            }
        }

        [Fact]
        public async Task Postgres_SimultaneousPosWithdrawals_Two80Against100_ExactlyOneSucceeds()
        {
            var connStr = GetConnectionString();
            if (string.IsNullOrWhiteSpace(connStr)) return;

            var schema = $"tenant_w2_wdr_{Guid.NewGuid():N}".Substring(0, 28);
            await SetupIsolatedSchemaAsync(connStr, schema);

            try
            {
                await using (var seedCtx = CreatePgContext(connStr, schema))
                {
                    seedCtx.CaisseMovements.Add(new CaisseMovement
                    {
                        SalesSiteId = 1,
                        MovementDate = DateTime.Now,
                        Type = "ENTREE",
                        Reason = "ENCAISSEMENT",
                        Amount = 100.000m,
                        Status = "ACTIVE",
                        IsDeleted = false
                    });
                    await seedCtx.SaveChangesAsync();
                }

                var lockProvider = new PostgresCaisseLockProvider();

                // Two simultaneous 80 TND POS withdrawals against a 100 TND balance
                var tasks = new[] { 1, 2 }.Select(i => Task.Run(async () =>
                {
                    await using var ctx = CreatePgContext(connStr, schema);
                    var svc = new CaisseService(
                        ctx,
                        new CaisseMovementRepository(ctx),
                        new SalesSitesRepository(ctx),
                        lockProvider);

                    return await svc.AddMovementAsync(new CreateCaisseMovementDto
                    {
                        SalesSiteId = 1,
                        Type = "SORTIE",
                        Reason = "DEPENSE_DIVERS",
                        Amount = 80.000m,
                        Notes = $"Retrait simultané #{i}",
                        IdempotencyKey = $"wdr-80-{i}"
                    });
                })).ToArray();

                var results = await Task.WhenAll(tasks);

                Assert.Equal(1, results.Count(r => r.IsSuccess));
                Assert.Equal(1, results.Count(r => !r.IsSuccess && r.ErrorCode == "INSUFFICIENT_POS_BALANCE"));

                await using var verifyCtx = CreatePgContext(connStr, schema);
                var repo = new CaisseMovementRepository(verifyCtx);
                Assert.Equal(20.000m, await repo.GetBalanceBySiteAsync(1));
            }
            finally
            {
                await DropIsolatedSchemaAsync(connStr, schema);
            }
        }

        [Fact]
        public async Task Postgres_ConcurrentApprovisionnementAcrossDifferentSites_PreventsCentralOverdraft()
        {
            var connStr = GetConnectionString();
            if (string.IsNullOrWhiteSpace(connStr)) return;

            var schema = $"tenant_w2_trf_{Guid.NewGuid():N}".Substring(0, 28);
            await SetupIsolatedSchemaAsync(connStr, schema);

            try
            {
                // Seed Caisse Principale with 100 TND (via a REMISE_CENTRALE from Site 1)
                await using (var seedCtx = CreatePgContext(connStr, schema))
                {
                    seedCtx.CaisseMovements.AddRange(
                        new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-2), Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 100.000m, Status = "ACTIVE", IsDeleted = false },
                        new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-1), Type = "SORTIE", Reason = "REMISE_CENTRALE", Amount = 100.000m, Status = "ACTIVE", IsDeleted = false }
                    );
                    await seedCtx.SaveChangesAsync();
                }

                var lockProvider = new PostgresCaisseLockProvider();

                // Site 1 and Site 3 simultaneously request 70 TND each from the 100 TND Caisse Principale
                var targetSites = new[] { 1, 3 };
                var tasks = targetSites.Select(siteId => Task.Run(async () =>
                {
                    await using var ctx = CreatePgContext(connStr, schema);
                    var svc = new CaisseService(
                        ctx,
                        new CaisseMovementRepository(ctx),
                        new SalesSitesRepository(ctx),
                        lockProvider);

                    return await svc.AddMovementAsync(new CreateCaisseMovementDto
                    {
                        SalesSiteId = siteId,
                        Type = "ENTREE",
                        Reason = "APPROVISIONNEMENT",
                        Amount = 70.000m,
                        Notes = $"Appro concurrent site {siteId}",
                        IdempotencyKey = $"appro-conc-site-{siteId}"
                    });
                })).ToArray();

                var results = await Task.WhenAll(tasks);

                Assert.Equal(1, results.Count(r => r.IsSuccess));
                Assert.Equal(1, results.Count(r => !r.IsSuccess && r.ErrorCode == "INSUFFICIENT_MAIN_CAISSE_BALANCE"));

                var winner = Assert.Single(results, r => r.IsSuccess);
                Assert.NotNull(winner.Data!.TransferGroupId);

                await using var verifyCtx = CreatePgContext(connStr, schema);
                var repo = new CaisseMovementRepository(verifyCtx);

                // Central balance must be 100 - 70 = 30 TND
                Assert.Equal(30.000m, await repo.GetCaissePrincipaleBalanceAsync());

                // Total POS balance across Site 1 + Site 3 must be 70 TND
                var site1Bal = await repo.GetBalanceBySiteAsync(1);
                var site3Bal = await repo.GetBalanceBySiteAsync(3);
                Assert.Equal(70.000m, site1Bal + site3Bal);

                // Exactly 2 paired rows with the winning TransferGroupId
                var paired = await verifyCtx.CaisseMovements
                    .Where(m => m.TransferGroupId == winner.Data.TransferGroupId)
                    .ToListAsync();
                Assert.Equal(2, paired.Count);
                Assert.Contains(paired, m => m.SalesSiteId == null && m.Type == "SORTIE" && m.Reason == "APPROVISIONNEMENT_CENTRALE" && m.Amount == 70.000m);
                Assert.Contains(paired, m => m.SalesSiteId == winner.Data.SalesSiteId && m.Type == "ENTREE" && m.Reason == "APPROVISIONNEMENT" && m.Amount == 70.000m);
            }
            finally
            {
                await DropIsolatedSchemaAsync(connStr, schema);
            }
        }

        [Fact]
        public async Task Postgres_ConcurrentReversalOfPairedApprovisionnement_ExactlyOneSucceeds_AndBalancesExact()
        {
            var connStr = GetConnectionString();
            if (string.IsNullOrWhiteSpace(connStr)) return;

            var schema = $"tenant_w3_rev_{Guid.NewGuid():N}".Substring(0, 28);
            await SetupIsolatedSchemaAsync(connStr, schema);

            try
            {
                // Seed POS = 200, Central = 800
                await using (var seedCtx = CreatePgContext(connStr, schema))
                {
                    seedCtx.CaisseMovements.AddRange(
                        new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-2), Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 1000.000m, Status = "ACTIVE" },
                        new CaisseMovement { SalesSiteId = 1, MovementDate = DateTime.Now.AddHours(-1), Type = "SORTIE", Reason = "REMISE_CENTRALE", Amount = 800.000m, Status = "ACTIVE" }
                    );
                    await seedCtx.SaveChangesAsync();
                }

                var lockProvider = new PostgresCaisseLockProvider();
                var adminActor = new ms.webapp.api.acya.Interfaces.CaisseActorContext { UserId = 1, IsAdmin = true, DefaultSiteId = 1 };

                int approPosId;
                await using (var createCtx = CreatePgContext(connStr, schema))
                {
                    var svc = new CaisseService(createCtx, new CaisseMovementRepository(createCtx), new SalesSitesRepository(createCtx), lockProvider);
                    var created = await svc.AddMovementAsync(new CreateCaisseMovementDto
                    {
                        SalesSiteId = 1, Type = "ENTREE", Reason = "APPROVISIONNEMENT", Amount = 300.000m
                    }, adminActor);
                    Assert.True(created.IsSuccess);
                    approPosId = created.Data!.Id;
                }

                // Fire 5 concurrent reversal requests against the paired APPROVISIONNEMENT
                var tasks = Enumerable.Range(1, 5).Select(i => Task.Run(async () =>
                {
                    await using var ctx = CreatePgContext(connStr, schema);
                    var svc = new CaisseService(ctx, new CaisseMovementRepository(ctx), new SalesSitesRepository(ctx), lockProvider);
                    return await svc.ReverseMovementAsync(approPosId, new ReverseCaisseMovementDto
                    {
                        Reason = $"Annulation concurrente #{i}"
                    }, adminActor);
                })).ToArray();

                var results = await Task.WhenAll(tasks);

                Assert.Equal(1, results.Count(r => r.IsSuccess));
                Assert.Equal(4, results.Count(r => !r.IsSuccess && r.StatusCode == 409 && r.ErrorCode == "ALREADY_REVERSED"));

                await using var verifyCtx = CreatePgContext(connStr, schema);
                var repo = new CaisseMovementRepository(verifyCtx);
                Assert.Equal(200.000m, await repo.GetBalanceBySiteAsync(1));
                Assert.Equal(800.000m, await repo.GetCaissePrincipaleBalanceAsync());
            }
            finally
            {
                await DropIsolatedSchemaAsync(connStr, schema);
            }
        }

        [Fact]
        public async Task Postgres_SqlDateFilteringBeforePagination_AndExpenseHistoryDailyTotals()
        {
            var connStr = GetConnectionString();
            if (string.IsNullOrWhiteSpace(connStr)) return;

            var schema = $"tenant_w4_sql_{Guid.NewGuid():N}".Substring(0, 28);
            await SetupIsolatedSchemaAsync(connStr, schema);

            try
            {
                var yesterday = DateTime.Today.AddDays(-1);
                var today = DateTime.Today;

                await using (var seedCtx = CreatePgContext(connStr, schema))
                {
                    // Seed 110 movements today
                    for (int i = 1; i <= 110; i++)
                    {
                        seedCtx.CaisseMovements.Add(new CaisseMovement
                        {
                            SalesSiteId = 1,
                            MovementDate = today.AddMinutes(i),
                            Type = "ENTREE",
                            Reason = "ENCAISSEMENT",
                            Amount = 10.000m,
                            Status = "ACTIVE"
                        });
                    }

                    // Seed 3 DEPENSE_DIVERS yesterday (1 reversed) + 1 ENCAISSEMENT yesterday
                    seedCtx.CaisseMovements.AddRange(
                        new CaisseMovement { SalesSiteId = 1, MovementDate = yesterday.AddHours(9), Type = "ENTREE", Reason = "ENCAISSEMENT", Amount = 500.000m, Status = "ACTIVE" },
                        new CaisseMovement { SalesSiteId = 1, MovementDate = yesterday.AddHours(10), Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 35.000m, Notes = "Papeterie", Status = "ACTIVE" },
                        new CaisseMovement { SalesSiteId = 1, MovementDate = yesterday.AddHours(11), Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 50.000m, Notes = "Annulée", Status = "REVERSED", ReversalReason = "Erreur" },
                        new CaisseMovement { SalesSiteId = 1, MovementDate = yesterday.AddHours(15), Type = "SORTIE", Reason = "DEPENSE_DIVERS", Amount = 20.500m, Notes = "Eau", Status = "ACTIVE" }
                    );
                    await seedCtx.SaveChangesAsync();
                }

                await using var verifyCtx = CreatePgContext(connStr, schema);
                var repo = new CaisseMovementRepository(verifyCtx);

                // 1. SQL-side date filter returns all 4 yesterday movements despite 110 newer today movements
                var yMovements = await repo.GetMovementsBySiteAndDateAsync(1, yesterday, count: 10, page: 1);
                Assert.Equal(4, yMovements.Count);
                Assert.Equal(new[] { 20.500m, 50.000m, 35.000m, 500.000m }, yMovements.Select(m => m.Amount).ToArray());

                // 2. Expense history computes exact SQL-side active total excluding reversed expense
                var expenses = await repo.GetExpenseHistoryAsync(1, yesterday, today, page: 1, pageSize: 10);
                Assert.Equal(3, expenses.TotalCount);
                Assert.Equal(55.500m, expenses.PeriodActiveTotal); // 35.000 + 20.500 (50.000 REVERSED excluded)
                var daySummary = Assert.Single(expenses.DailyTotals);
                Assert.Equal(yesterday.ToString("yyyy-MM-dd"), daySummary.Date);
                Assert.Equal(55.500m, daySummary.ActiveTotal);
                Assert.Equal(2, daySummary.ActiveCount);
                Assert.Equal(1, daySummary.ReversedCount);
            }
            finally
            {
                await DropIsolatedSchemaAsync(connStr, schema);
            }
        }
    }
}
