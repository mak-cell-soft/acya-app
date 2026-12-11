using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading.Tasks;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.Controllers;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.Categories;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.Services;
using Xunit;

namespace ms.webapp.api.acya.tests
{
    public class SettingsExcelExportTests
    {
        private static WoodAppContext CreateContext(string dbName, string tenantSlug)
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

        [Fact]
        public void ReportsController_RequiresAuthorization_AndDoesNotAllowAnonymous()
        {
            var controllerType = typeof(ReportsController);
            var authorizeAttr = controllerType.GetCustomAttribute<AuthorizeAttribute>();
            var allowAnonOnController = controllerType.GetCustomAttribute<AllowAnonymousAttribute>();

            var exportMethod = controllerType.GetMethod(nameof(ReportsController.Export));
            Assert.NotNull(exportMethod);
            var allowAnonOnMethod = exportMethod!.GetCustomAttribute<AllowAnonymousAttribute>();

            Assert.NotNull(authorizeAttr);
            Assert.Null(allowAnonOnController);
            Assert.Null(allowAnonOnMethod);
        }

        [Fact]
        public async Task ReportsController_ExportSettingsXlsx_ReturnsValidExcelFileWithExpectedMimeTypeAndTenantContent()
        {
            using var ctx = CreateContext(nameof(ReportsController_ExportSettingsXlsx_ReturnsValidExcelFileWithExpectedMimeTypeAndTenantContent), "tenant_alpha");
            ctx.AppVariables.AddRange(
                new AppVariable { Id = 1, Nature = "Tva", Name = "TVA 19%", Value = 19, isActive = true, isDeleted = false },
                new AppVariable { Id = 2, Nature = "thickness", Name = "38mm", Value = 38, isActive = true, isDeleted = false }
            );
            ctx.Parents.Add(new Parent { Id = 1, Reference = "CARR", Description = "Produits de carrière", IsDeleted = false });
            ctx.Banks.Add(new Bank { Id = 1, Reference = "BIAT", Designation = "Banque BIAT", IsDeleted = false });
            await ctx.SaveChangesAsync();

            var reportService = new ReportService(ctx);
            var controller = new ReportsController(reportService);

            var result = await controller.Export("settings", "xlsx");

            var fileResult = Assert.IsType<FileContentResult>(result);
            Assert.Equal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileResult.ContentType);
            Assert.EndsWith(".xlsx", fileResult.FileDownloadName);
            Assert.NotNull(fileResult.FileContents);
            Assert.True(fileResult.FileContents.Length > 100);
            // Verify ZIP/OOXML magic header "PK"
            Assert.Equal((byte)'P', fileResult.FileContents[0]);
            Assert.Equal((byte)'K', fileResult.FileContents[1]);

            using var ms = new MemoryStream(fileResult.FileContents);
            using var workbook = new XLWorkbook(ms);
            Assert.True(workbook.Worksheets.Count >= 1);
            var allCellValues = workbook.Worksheets
                .SelectMany(ws => ws.CellsUsed().Select(c => c.GetString()))
                .ToList();
            Assert.Contains("TVA 19%", allCellValues);
        }

        [Fact]
        public async Task ReportsController_ExportSettingsXlsx_PreservesTenantIsolation()
        {
            using var ctxA = CreateContext($"{nameof(ReportsController_ExportSettingsXlsx_PreservesTenantIsolation)}_A", "tenant_a");
            using var ctxB = CreateContext($"{nameof(ReportsController_ExportSettingsXlsx_PreservesTenantIsolation)}_B", "tenant_b");

            ctxA.AppVariables.Add(new AppVariable { Id = 1, Nature = "Tva", Name = "TENANT_A_TVA", Value = 19, isActive = true, isDeleted = false });
            ctxB.AppVariables.Add(new AppVariable { Id = 1, Nature = "Tva", Name = "TENANT_B_SECRET_TVA", Value = 7, isActive = true, isDeleted = false });
            await ctxA.SaveChangesAsync();
            await ctxB.SaveChangesAsync();

            var controllerA = new ReportsController(new ReportService(ctxA));
            var resultA = Assert.IsType<FileContentResult>(await controllerA.Export("settings", "xlsx"));

            using var ms = new MemoryStream(resultA.FileContents);
            using var wb = new XLWorkbook(ms);
            var cellsA = wb.Worksheets.SelectMany(ws => ws.CellsUsed().Select(c => c.GetString())).ToList();

            Assert.Contains("TENANT_A_TVA", cellsA);
            Assert.DoesNotContain("TENANT_B_SECRET_TVA", cellsA);
        }

        [Fact]
        public async Task ReportsController_ExportInvalidType_ReturnsBadRequest()
        {
            using var ctx = CreateContext(nameof(ReportsController_ExportInvalidType_ReturnsBadRequest), "tenant_alpha");
            var controller = new ReportsController(new ReportService(ctx));

            var result = await controller.Export("unknown_report_type", "xlsx");
            Assert.IsType<BadRequestObjectResult>(result);
        }
    }
}
