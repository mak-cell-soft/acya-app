using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Moq;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.api.Extentions;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.core.Entities.DTOs;
using Xunit;

namespace ms.webapp.api.acya.tests
{
    public class PaymentsAuthorizationTests
    {
        private static ClaimsPrincipal CreatePrincipal(string role, int userId = 10)
        {
            return new ClaimsPrincipal(new ClaimsIdentity(new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Role, role),
                new Claim(ClaimTypes.Name, $"test.{role.ToLowerInvariant()}")
            }, "TestAuth"));
        }

        private static IAuthorizationService BuildAuthorizationService()
        {
            var services = new ServiceCollection();
            services.AddLogging();
            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["JWTSettings:securityKey"] = "test-super-secret-signing-key-for-unit-tests-only-1234567890",
                    ["JWTSettings:ValidAudience"] = "test-audience",
                    ["JWTSettings:ValidIssuer"] = "test-issuer",
                    ["ASPNETCORE_ENVIRONMENT"] = "Development"
                })
                .Build();

            services.AddIdentityServices(config);
            var provider = services.BuildServiceProvider();
            return provider.GetRequiredService<IAuthorizationService>();
        }

        private static PaymentsController CreateController(
            Mock<IPaymentService> paymentServiceMock,
            ClaimsPrincipal principal)
        {
            var loggerMock = new Mock<ILogger<PaymentsController>>();
            return new PaymentsController(paymentServiceMock.Object, loggerMock.Object)
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext
                    {
                        User = principal
                    }
                }
            };
        }

        [Theory]
        [InlineData(nameof(PaymentsController.Search))]
        [InlineData(nameof(PaymentsController.GetBySupplier))]
        [InlineData(nameof(PaymentsController.GetTraitesBySupplier))]
        public void SensitivePaymentEndpoints_DeclareRequireAdminRolePolicy(string methodName)
        {
            var method = typeof(PaymentsController).GetMethod(methodName);
            Assert.NotNull(method);

            var authorizeAttrs = method!.GetCustomAttributes<AuthorizeAttribute>(inherit: true).ToList();
            Assert.Contains(authorizeAttrs, attr => attr.Policy == "RequireAdminRole");
        }

        [Theory]
        [InlineData("SuperAdmin", true)]
        [InlineData("Admin", true)]
        [InlineData("InvoiceAgent", false)]
        [InlineData("User", false)]
        [InlineData("Seller", false)]
        [InlineData("StoreManager", false)]
        [InlineData("Driver", false)]
        [InlineData("Conductor", false)]
        public async Task RequireAdminRolePolicy_EvaluatesCorrectlyForAllRoles(string role, bool expectedSucceeded)
        {
            var authService = BuildAuthorizationService();
            var principal = CreatePrincipal(role);

            var result = await authService.AuthorizeAsync(principal, null, "RequireAdminRole");

            Assert.Equal(expectedSucceeded, result.Succeeded);
        }

        [Theory]
        [InlineData("Admin")]
        [InlineData("SuperAdmin")]
        public async Task Search_AdminAndSuperAdmin_ReturnsOkWithPayments(string role)
        {
            var serviceMock = new Mock<IPaymentService>();
            var expected = new PagedResult<PaymentDto>
            {
                Items = new List<PaymentDto>
                {
                    new PaymentDto
                    {
                        PaymentId = 1,
                        CustomerName = "Fournisseur Test",
                        CounterpartType = "Supplier",
                        Amount = 1500m,
                        PaymentMethod = "CHEQUE"
                    }
                },
                TotalCount = 1,
                PageNumber = 1,
                PageSize = 5
            };
            serviceMock.Setup(s => s.SearchAsync(It.IsAny<PaymentSearchDto>())).ReturnsAsync(expected);

            var controller = CreateController(serviceMock, CreatePrincipal(role));
            var actionResult = await controller.Search(new PaymentSearchDto { PageNumber = 1, PageSize = 5 });

            var ok = Assert.IsType<OkObjectResult>(actionResult.Result);
            var payload = Assert.IsType<PagedResult<PaymentDto>>(ok.Value);
            Assert.Single(payload.Items);
            Assert.Equal("Supplier", payload.Items.First().CounterpartType);
        }

        [Theory]
        [InlineData("InvoiceAgent", "supplier", false)]
        [InlineData("InvoiceAgent", null, false)]
        [InlineData("InvoiceAgent", "customer", true)]
        [InlineData("User", "supplier", false)]
        [InlineData("User", null, false)]
        [InlineData("User", "customer", true)]
        public async Task GetDashboardPayments_NonAdmin_RequestingSupplierOrUnfilteredOrAllSites_ReturnsForbid(
            string role,
            string? documentSide,
            bool allSites)
        {
            var serviceMock = new Mock<IPaymentService>();
            var controller = CreateController(serviceMock, CreatePrincipal(role));

            var actionResult = await controller.GetDashboardPayments(
                date: "2026-12-16",
                appuserid: 10,
                documentSide: documentSide,
                monthOnly: false,
                allSites: allSites);

            Assert.IsType<ForbidResult>(actionResult.Result);
            serviceMock.Verify(
                s => s.GetDashboardPaymentsAsync(
                    It.IsAny<DateTime>(),
                    It.IsAny<int>(),
                    It.IsAny<string?>(),
                    It.IsAny<bool>(),
                    It.IsAny<bool>(),
                    It.IsAny<DateTime?>(),
                    It.IsAny<DateTime?>()),
                Times.Never);
        }

        [Theory]
        [InlineData("InvoiceAgent")]
        [InlineData("User")]
        public async Task GetDashboardPayments_NonAdmin_RequestingCustomerSideForOwnSite_ReturnsOk(string role)
        {
            var serviceMock = new Mock<IPaymentService>();
            serviceMock
                .Setup(s => s.GetDashboardPaymentsAsync(
                    It.IsAny<DateTime>(),
                    10,
                    "customer",
                    false,
                    false,
                    null,
                    null))
                .ReturnsAsync(new List<DashboardPaymentDto>());

            var controller = CreateController(serviceMock, CreatePrincipal(role, userId: 10));

            var actionResult = await controller.GetDashboardPayments(
                date: "2026-12-16",
                appuserid: 10,
                documentSide: "customer",
                monthOnly: false,
                allSites: false);

            Assert.IsType<OkObjectResult>(actionResult.Result);
        }

        [Theory]
        [InlineData("Admin")]
        [InlineData("SuperAdmin")]
        public async Task GetDashboardPayments_Admin_RequestingSupplierSideAllSites_ReturnsOk(string role)
        {
            var serviceMock = new Mock<IPaymentService>();
            serviceMock
                .Setup(s => s.GetDashboardPaymentsAsync(
                    It.IsAny<DateTime>(),
                    10,
                    "supplier",
                    true,
                    true,
                    null,
                    null))
                .ReturnsAsync(new List<DashboardPaymentDto>());

            var controller = CreateController(serviceMock, CreatePrincipal(role, userId: 10));

            var actionResult = await controller.GetDashboardPayments(
                date: "2026-12-16",
                appuserid: 10,
                documentSide: "supplier",
                monthOnly: true,
                allSites: true);

            Assert.IsType<OkObjectResult>(actionResult.Result);
        }

        [Theory]
        [InlineData("InvoiceAgent")]
        [InlineData("User")]
        public async Task GetById_NonAdmin_SupplierPayment_ReturnsForbid(string role)
        {
            var serviceMock = new Mock<IPaymentService>();
            serviceMock.Setup(s => s.GetByIdAsync(99)).ReturnsAsync(new PaymentDto
            {
                PaymentId = 99,
                CounterpartType = "Supplier",
                CustomerName = "Fournisseur Confidentiel",
                Amount = 5000m
            });

            var controller = CreateController(serviceMock, CreatePrincipal(role));
            var actionResult = await controller.GetById(99);

            Assert.IsType<ForbidResult>(actionResult.Result);
        }

        [Theory]
        [InlineData("Admin")]
        [InlineData("SuperAdmin")]
        public async Task GetById_Admin_SupplierPayment_ReturnsOk(string role)
        {
            var serviceMock = new Mock<IPaymentService>();
            serviceMock.Setup(s => s.GetByIdAsync(99)).ReturnsAsync(new PaymentDto
            {
                PaymentId = 99,
                CounterpartType = "Supplier",
                CustomerName = "Fournisseur Confidentiel",
                Amount = 5000m
            });

            var controller = CreateController(serviceMock, CreatePrincipal(role));
            var actionResult = await controller.GetById(99);

            var ok = Assert.IsType<OkObjectResult>(actionResult.Result);
            var dto = Assert.IsType<PaymentDto>(ok.Value);
            Assert.Equal(99, dto.PaymentId);
        }

        [Theory]
        [InlineData("InvoiceAgent")]
        [InlineData("User")]
        public async Task GetEcheances_NonAdmin_PurchaseSide_ReturnsForbid(string role)
        {
            var serviceMock = new Mock<IPaymentService>();
            var controller = CreateController(serviceMock, CreatePrincipal(role));

            var actionResult = await controller.GetEcheances(DateTime.Today, DateTime.Today.AddDays(30), "purchase");

            Assert.IsType<ForbidResult>(actionResult.Result);
            serviceMock.Verify(
                s => s.GetEcheancesAsync(It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<string?>()),
                Times.Never);
        }

        [Theory]
        [InlineData("Admin")]
        [InlineData("SuperAdmin")]
        public async Task GetEcheances_Admin_PurchaseSide_ReturnsOk(string role)
        {
            var serviceMock = new Mock<IPaymentService>();
            serviceMock
                .Setup(s => s.GetEcheancesAsync(It.IsAny<DateTime>(), It.IsAny<DateTime>(), "purchase"))
                .ReturnsAsync(new List<SupplierEcheanceDto>());

            var controller = CreateController(serviceMock, CreatePrincipal(role));
            var actionResult = await controller.GetEcheances(DateTime.Today, DateTime.Today.AddDays(30), "purchase");

            Assert.IsType<OkObjectResult>(actionResult.Result);
        }
    }
}
