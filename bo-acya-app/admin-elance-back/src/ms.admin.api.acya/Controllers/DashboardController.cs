using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.admin.api.acya.common.Auth;
using ms.admin.api.acya.common.Enums;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Interfaces;
using ms.admin.api.acya.infrastructure;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace ms.admin.api.acya.Controllers
{
    [ApiController]
    [Route("api/admin/[controller]")]
    [Authorize(Policy = AdminPermissions.DashboardRead)]
    public class DashboardController : ControllerBase
    {
        private readonly MasterDbContext _context;
        private readonly ISupportTicketAdminService _supportTicketService;

        public DashboardController(
            MasterDbContext context,
            ISupportTicketAdminService supportTicketService)
        {
            _context = context;
            _supportTicketService = supportTicketService;
        }

        [HttpGet("metrics")]
        public async Task<IActionResult> GetMetrics(CancellationToken cancellationToken)
        {
            var totalTenants = await _context.Enterprises.CountAsync(cancellationToken);
            var activeTenants = await _context.Enterprises.CountAsync(x => x.IsActive, cancellationToken);
            var mrr = await ComputeMonthlyRecurringRevenueAsync(cancellationToken);

            return Ok(new
            {
                TotalTenants = totalTenants,
                ActiveTenants = activeTenants,
                MonthlyRecurringRevenue = mrr
            });
        }

        [HttpGet("crm-analytics")]
        public async Task<ActionResult<CrmDashboardAnalyticsDto>> GetCrmAnalytics(CancellationToken cancellationToken)
        {
            var now = DateTime.UtcNow;
            var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);

            var customers = await _context.CrmCustomers
                .AsNoTracking()
                .Where(c => !c.IsDeleted)
                .Select(c => new { c.Id, c.Status, c.LeadSource, c.CreatedAt, c.ConvertedAt, c.EnterpriseId })
                .ToListAsync(cancellationToken);

            var opportunities = await _context.CrmOpportunities
                .AsNoTracking()
                .Where(o => !o.IsDeleted)
                .Select(o => new { o.Id, o.Stage, o.ExpectedRevenue, o.Probability })
                .ToListAsync(cancellationToken);

            var enterprises = await _context.Enterprises
                .AsNoTracking()
                .Select(e => new { e.Id, e.IsActive, e.Status })
                .ToListAsync(cancellationToken);

            var pendingActivities = await _context.CrmActivities
                .AsNoTracking()
                .Include(a => a.Customer)
                .Include(a => a.Opportunity)
                .Include(a => a.AssignedToUser)
                .Where(a => a.Status == CrmActivityStatus.Pending)
                .OrderBy(a => a.DueDate)
                .ToListAsync(cancellationToken);

            var totalCustomers = customers.Count;
            var activeCustomers = customers.Count(c => c.Status == CrmCustomerStatus.Active);
            var prospectsCount = customers.Count(c => c.Status == CrmCustomerStatus.Prospect);
            var inactiveCustomers = customers.Count(c => c.Status == CrmCustomerStatus.Inactive);
            var formerCustomers = customers.Count(c => c.Status == CrmCustomerStatus.Former);
            var newThisMonth = customers.Count(c => c.CreatedAt >= monthStart);

            var convertedCount = customers.Count(c => c.ConvertedAt.HasValue || c.EnterpriseId.HasValue || c.Status == CrmCustomerStatus.Active);
            var conversionRate = totalCustomers > 0
                ? Math.Round((decimal)convertedCount / totalCustomers * 100m, 1)
                : 0m;

            var openStages = new[]
            {
                CrmOpportunityStage.NewLead,
                CrmOpportunityStage.Qualified,
                CrmOpportunityStage.DemoScheduled,
                CrmOpportunityStage.ProposalSent,
                CrmOpportunityStage.Negotiation
            };

            var openOpps = opportunities.Where(o => openStages.Contains(o.Stage)).ToList();
            var totalPipeline = openOpps.Sum(o => o.ExpectedRevenue);
            var weightedPipeline = Math.Round(openOpps.Sum(o => o.ExpectedRevenue * o.Probability / 100m), 2);

            var overdueCount = pendingActivities.Count(a => a.DueDate < now);
            var mrr = await ComputeMonthlyRecurringRevenueAsync(cancellationToken);

            // 6-month customer growth trend
            var growthTrend = new List<MonthlyGrowthPointDto>();
            for (int i = 5; i >= 0; i--)
            {
                var start = monthStart.AddMonths(-i);
                var end = start.AddMonths(1);
                growthTrend.Add(new MonthlyGrowthPointDto
                {
                    Month = start.ToString("yyyy-MM"),
                    NewCustomers = customers.Count(c => c.CreatedAt >= start && c.CreatedAt < end),
                    Conversions = customers.Count(c => c.ConvertedAt.HasValue && c.ConvertedAt.Value >= start && c.ConvertedAt.Value < end),
                    CumulativeTotal = customers.Count(c => c.CreatedAt < end)
                });
            }

            // Pipeline by stage
            var pipelineByStage = Enum.GetValues<CrmOpportunityStage>()
                .Select(stage =>
                {
                    var group = opportunities.Where(o => o.Stage == stage).ToList();
                    return new LabelCountValueDto
                    {
                        Label = stage.ToString(),
                        Count = group.Count,
                        Value = group.Sum(o => o.ExpectedRevenue)
                    };
                })
                .ToList();

            // Acquisition sources
            var acquisitionSources = customers
                .GroupBy(c => c.LeadSource.ToString())
                .Select(g => new LabelCountValueDto
                {
                    Label = g.Key,
                    Count = g.Count(),
                    Value = g.Count()
                })
                .OrderByDescending(x => x.Count)
                .ToList();

            // Support tickets by status (reusing existing cross-tenant SupportTicketAdminService)
            var ticketCounts = await _supportTicketService.GetTicketStatusCountsAsync(null, cancellationToken);
            var supportByStatus = ticketCounts
                .Select(kv => new LabelCountValueDto
                {
                    Label = kv.Key,
                    Count = kv.Value,
                    Value = kv.Value
                })
                .ToList();

            var upcomingOrOverdue = pendingActivities
                .Take(8)
                .Select(a => new CrmActivityDto
                {
                    Id = a.Id,
                    CustomerId = a.CustomerId,
                    CustomerName = a.Customer?.CompanyName ?? "",
                    OpportunityId = a.OpportunityId,
                    OpportunityTitle = a.Opportunity?.Title,
                    ContactId = a.ContactId,
                    Type = a.Type,
                    Title = a.Title,
                    Description = a.Description,
                    DueDate = a.DueDate,
                    Status = a.Status,
                    Priority = a.Priority,
                    AssignedToUserId = a.AssignedToUserId,
                    AssignedToName = a.AssignedToUser?.FullName ?? a.AssignedToUser?.Username,
                    CreatedAt = a.CreatedAt
                })
                .ToList();

            return Ok(new CrmDashboardAnalyticsDto
            {
                TotalCustomers = totalCustomers,
                ActiveCustomers = activeCustomers,
                ProspectsCount = prospectsCount,
                InactiveCustomers = inactiveCustomers,
                FormerCustomers = formerCustomers,
                NewCustomersThisMonth = newThisMonth,
                LeadConversionRate = conversionRate,
                TotalPipelineValue = totalPipeline,
                WeightedPipelineValue = weightedPipeline,
                OpenOpportunitiesCount = openOpps.Count,
                OverdueActivitiesCount = overdueCount,
                PendingActivitiesCount = pendingActivities.Count,
                MonthlyRecurringRevenue = mrr,
                TotalTenants = enterprises.Count,
                ActiveTenants = enterprises.Count(e => e.IsActive),
                PendingTenants = enterprises.Count(e => e.Status == TenantStatus.Pending),
                CustomerGrowthTrend = growthTrend,
                PipelineByStage = pipelineByStage,
                AcquisitionSources = acquisitionSources,
                SupportTicketsByStatus = supportByStatus,
                UpcomingOverdueActivities = upcomingOrOverdue
            });
        }

        private async Task<decimal> ComputeMonthlyRecurringRevenueAsync(CancellationToken cancellationToken)
        {
            var activeSubRevenue = await _context.TenantSubscriptions
                .AsNoTracking()
                .Where(s => s.Status == "ACTIVE" || s.Status == "PAYMENT_DUE")
                .SumAsync(s => (decimal?)s.Price, cancellationToken) ?? 0m;

            if (activeSubRevenue > 0)
                return activeSubRevenue;

            return await _context.Enterprises
                .AsNoTracking()
                .Where(e => e.IsActive)
                .SumAsync(e => (decimal?)e.PlanPrice, cancellationToken) ?? 0m;
        }
    }
}
