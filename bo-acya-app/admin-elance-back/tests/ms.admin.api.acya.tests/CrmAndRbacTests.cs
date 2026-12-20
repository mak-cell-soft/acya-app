using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;
using ms.admin.api.acya.common.Auth;
using ms.admin.api.acya.common.Enums;
using ms.admin.api.acya.Controllers;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.core.Interfaces;
using ms.admin.api.acya.infrastructure;
using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using Xunit;

namespace ms.admin.api.acya.tests
{
    public class CrmAndRbacTests
    {
        private static MasterDbContext CreateContext(string dbName)
        {
            var options = new DbContextOptionsBuilder<MasterDbContext>()
                .UseInMemoryDatabase(databaseName: dbName)
                .Options;
            return new MasterDbContext(options);
        }

        private static ControllerContext CreateUserContext(long userId = 1, string username = "admin", string role = AdminRoles.SuperAdmin)
        {
            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Name, username),
                new Claim(ClaimTypes.Role, role)
            };
            foreach (var p in AdminPermissions.GetPermissionsForRole(role))
                claims.Add(new Claim("permission", p));

            return new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test"))
                }
            };
        }

        [Fact]
        public void AdminPermissions_SuperAdminHasAllPermissions_ViewerIsReadOnly()
        {
            var superPerms = AdminPermissions.GetPermissionsForRole(AdminRoles.SuperAdmin);
            Assert.Equal(AdminPermissions.All.Count, superPerms.Count);
            Assert.Contains(AdminPermissions.UsersManage, superPerms);

            var viewerPerms = AdminPermissions.GetPermissionsForRole(AdminRoles.Viewer);
            Assert.Contains(AdminPermissions.CrmRead, viewerPerms);
            Assert.DoesNotContain(AdminPermissions.CrmWrite, viewerPerms);
            Assert.DoesNotContain(AdminPermissions.UsersManage, viewerPerms);
        }

        [Fact]
        public async Task CrmCustomers_Create_AddChannelsAndContacts_AndConvertToTenant()
        {
            await using var ctx = CreateContext(nameof(CrmCustomers_Create_AddChannelsAndContacts_AndConvertToTenant));
            var enterprise = new MasterEnterprise
            {
                Id = 42,
                Name = "Bois Atlas",
                Slug = "bois-atlas",
                SchemaName = "tenant_bois_atlas",
                ConnectionString = "Host=localhost;",
                IsActive = true,
                Plan = TenantPlan.Pro,
                Status = TenantStatus.Active,
                PlanPrice = 250m
            };
            ctx.Enterprises.Add(enterprise);
            await ctx.SaveChangesAsync();

            var mockTickets = new Mock<ISupportTicketAdminService>();
            mockTickets.Setup(s => s.GetTicketsAsync(It.IsAny<SupportTicketFilterDto>(), It.IsAny<CancellationToken>()))
                .ReturnsAsync(new SupportTicketPagedResultDto());

            var controller = new CrmCustomersController(ctx, mockTickets.Object)
            {
                ControllerContext = CreateUserContext()
            };

            var createResult = await controller.CreateCustomer(new UpsertCrmCustomerRequest
            {
                CompanyName = "Bois Atlas SARL",
                Status = CrmCustomerStatus.Prospect,
                LeadSource = CrmLeadSource.Referral,
                City = "Sfax",
                InitialChannels = new List<UpsertCrmChannelRequest>
                {
                    new() { ChannelType = CrmChannelType.Phone, Value = "+216 74 000 111", Label = "Siège", IsPrimary = true },
                    new() { ChannelType = CrmChannelType.Email, Value = "contact@bois-atlas.tn", Label = "Direction", IsPrimary = true }
                },
                InitialContact = new UpsertCrmContactRequest
                {
                    FirstName = "Sami",
                    LastName = "Ben Ali",
                    Role = CrmContactRole.Manager,
                    Email = "sami@bois-atlas.tn",
                    Phone = "+216 98 111 222"
                }
            }, CancellationToken.None);

            var okCreate = Assert.IsType<OkObjectResult>(createResult.Result);
            var created = Assert.IsType<CrmCustomerDetailDto>(okCreate.Value);
            Assert.Equal("Bois Atlas SARL", created.CompanyName);
            Assert.Equal(CrmCustomerStatus.Prospect, created.Status);
            Assert.Equal(2, created.Channels.Count);
            Assert.Single(created.Contacts);

            var linkResult = await controller.LinkTenant(created.Id, new LinkTenantRequest
            {
                EnterpriseId = 42,
                MarkAsActive = true
            }, CancellationToken.None);

            var okLink = Assert.IsType<OkObjectResult>(linkResult.Result);
            var converted = Assert.IsType<CrmCustomerDetailDto>(okLink.Value);
            Assert.Equal(CrmCustomerStatus.Active, converted.Status);
            Assert.Equal(42, converted.EnterpriseId);
            Assert.NotNull(converted.ConvertedAt);
            Assert.Equal("bois-atlas", converted.Enterprise?.Slug);
        }

        [Fact]
        public async Task CrmOpportunities_AndActivities_AndDashboardAnalytics_ComputeExpectedMetrics()
        {
            await using var ctx = CreateContext(nameof(CrmOpportunities_AndActivities_AndDashboardAnalytics_ComputeExpectedMetrics));
            ctx.Enterprises.Add(new MasterEnterprise
            {
                Id = 1,
                Name = "Active Co",
                Slug = "active-co",
                SchemaName = "tenant_active_co",
                ConnectionString = "Host=localhost;",
                IsActive = true,
                Plan = TenantPlan.Enterprise,
                Status = TenantStatus.Active,
                PlanPrice = 490m
            });
            var customer = new CrmCustomer
            {
                Id = 10,
                CompanyName = "Prospect Wood",
                Status = CrmCustomerStatus.Prospect,
                LeadSource = CrmLeadSource.Website,
                CreatedAt = DateTime.UtcNow
            };
            ctx.CrmCustomers.Add(customer);
            await ctx.SaveChangesAsync();

            var oppCtrl = new CrmOpportunitiesController(ctx) { ControllerContext = CreateUserContext() };
            var oppRes = await oppCtrl.CreateOpportunity(new UpsertCrmOpportunityRequest
            {
                CustomerId = 10,
                Title = "Pack Pro Annuel",
                Stage = CrmOpportunityStage.ProposalSent,
                ExpectedRevenue = 3600m,
                Probability = 70,
                LeadSource = CrmLeadSource.Website
            }, CancellationToken.None);
            Assert.IsType<OkObjectResult>(oppRes.Result);

            var actCtrl = new CrmActivitiesController(ctx) { ControllerContext = CreateUserContext() };
            var actRes = await actCtrl.CreateActivity(new UpsertCrmActivityRequest
            {
                CustomerId = 10,
                Type = CrmActivityType.Call,
                Title = "Relance devis",
                DueDate = DateTime.UtcNow.AddDays(-2),
                Priority = CrmActivityPriority.High
            }, CancellationToken.None);
            Assert.IsType<OkObjectResult>(actRes.Result);

            var mockTickets = new Mock<ISupportTicketAdminService>();
            mockTickets.Setup(s => s.GetTicketStatusCountsAsync(null, It.IsAny<CancellationToken>()))
                .ReturnsAsync(new Dictionary<string, int> { ["New"] = 3, ["InProgress"] = 1, ["Resolved"] = 5 });

            var dashCtrl = new DashboardController(ctx, mockTickets.Object) { ControllerContext = CreateUserContext() };
            var dashRes = await dashCtrl.GetCrmAnalytics(CancellationToken.None);
            var okDash = Assert.IsType<OkObjectResult>(dashRes.Result);
            var analytics = Assert.IsType<CrmDashboardAnalyticsDto>(okDash.Value);

            Assert.Equal(1, analytics.TotalCustomers);
            Assert.Equal(1, analytics.ProspectsCount);
            Assert.Equal(3600m, analytics.TotalPipelineValue);
            Assert.Equal(2520m, analytics.WeightedPipelineValue);
            Assert.Equal(1, analytics.OverdueActivitiesCount);
            Assert.Equal(490m, analytics.MonthlyRecurringRevenue);
            Assert.Contains(analytics.SupportTicketsByStatus, s => s.Label == "New" && s.Count == 3);
        }

        [Fact]
        public async Task AdminUsers_PreventsDemotingLastSuperAdmin()
        {
            await using var ctx = CreateContext(nameof(AdminUsers_PreventsDemotingLastSuperAdmin));
            ctx.SuperAdminUsers.Add(new SuperAdminUser
            {
                Id = 1,
                Username = "admin",
                PasswordHash = "hash",
                Role = AdminRoles.SuperAdmin,
                IsActive = true
            });
            await ctx.SaveChangesAsync();

            var ctrl = new AdminUsersController(ctx) { ControllerContext = CreateUserContext() };
            var result = await ctrl.UpdateUser(1, new UpdateAdminUserRequest { Role = AdminRoles.Sales }, CancellationToken.None);
            Assert.IsType<BadRequestObjectResult>(result.Result);
        }
    }
}
