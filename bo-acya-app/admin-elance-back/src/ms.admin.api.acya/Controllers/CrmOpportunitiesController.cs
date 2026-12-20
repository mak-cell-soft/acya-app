using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.admin.api.acya.common.Auth;
using ms.admin.api.acya.common.Enums;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.infrastructure;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;

namespace ms.admin.api.acya.Controllers
{
    [ApiController]
    [Route("api/admin/crm/opportunities")]
    [Authorize(Policy = AdminPermissions.CrmRead)]
    public class CrmOpportunitiesController : ControllerBase
    {
        private readonly MasterDbContext _context;

        public CrmOpportunitiesController(MasterDbContext context)
        {
            _context = context;
        }

        private (long? UserId, string Username) GetCurrentUser()
        {
            var idClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("sub")?.Value;
            long? uid = long.TryParse(idClaim, out var parsed) ? parsed : null;
            var name = User.Identity?.Name ?? User.FindFirst("unique_name")?.Value ?? "Admin";
            return (uid, name);
        }

        [HttpGet]
        public async Task<ActionResult<List<CrmOpportunityDto>>> GetOpportunities(
            [FromQuery] CrmOpportunityStage? stage = null,
            [FromQuery] long? customerId = null,
            [FromQuery] long? ownerUserId = null,
            [FromQuery] string? search = null,
            CancellationToken cancellationToken = default)
        {
            var query = _context.CrmOpportunities
                .AsNoTracking()
                .Include(o => o.Customer)
                .Include(o => o.OwnerUser)
                .Where(o => !o.IsDeleted && !o.Customer.IsDeleted)
                .AsQueryable();

            if (stage.HasValue)
                query = query.Where(o => o.Stage == stage.Value);

            if (customerId.HasValue)
                query = query.Where(o => o.CustomerId == customerId.Value);

            if (ownerUserId.HasValue)
                query = query.Where(o => o.OwnerUserId == ownerUserId.Value);

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim().ToLower();
                query = query.Where(o =>
                    o.Title.ToLower().Contains(term) ||
                    o.Customer.CompanyName.ToLower().Contains(term));
            }

            var items = await query
                .OrderByDescending(o => o.UpdatedAt)
                .Select(o => new CrmOpportunityDto
                {
                    Id = o.Id,
                    CustomerId = o.CustomerId,
                    CustomerName = o.Customer.CompanyName,
                    Title = o.Title,
                    Stage = o.Stage,
                    ExpectedRevenue = o.ExpectedRevenue,
                    Currency = o.Currency,
                    Probability = o.Probability,
                    ExpectedCloseDate = o.ExpectedCloseDate,
                    LeadSource = o.LeadSource,
                    OwnerUserId = o.OwnerUserId,
                    OwnerName = o.OwnerUser != null ? (o.OwnerUser.FullName ?? o.OwnerUser.Username) : null,
                    Notes = o.Notes,
                    LostReason = o.LostReason,
                    ClosedAt = o.ClosedAt,
                    CreatedAt = o.CreatedAt,
                    UpdatedAt = o.UpdatedAt
                })
                .ToListAsync(cancellationToken);

            return Ok(items);
        }

        [HttpPost]
        [Authorize(Policy = AdminPermissions.CrmPipeline)]
        public async Task<ActionResult<CrmOpportunityDto>> CreateOpportunity(
            [FromBody] UpsertCrmOpportunityRequest request,
            CancellationToken cancellationToken)
        {
            var customer = await _context.CrmCustomers.FirstOrDefaultAsync(c => c.Id == request.CustomerId && !c.IsDeleted, cancellationToken);
            if (customer == null)
                return NotFound(new { message = "Client CRM introuvable." });

            var (uid, username) = GetCurrentUser();
            var now = DateTime.UtcNow;

            var opp = new CrmOpportunity
            {
                CustomerId = request.CustomerId,
                Title = request.Title.Trim(),
                Stage = request.Stage,
                ExpectedRevenue = request.ExpectedRevenue,
                Currency = string.IsNullOrWhiteSpace(request.Currency) ? "TND" : request.Currency.Trim(),
                Probability = request.Probability,
                ExpectedCloseDate = request.ExpectedCloseDate?.ToUniversalTime(),
                LeadSource = request.LeadSource,
                OwnerUserId = request.OwnerUserId ?? uid,
                Notes = request.Notes?.Trim(),
                LostReason = request.LostReason?.Trim(),
                ClosedAt = request.Stage is CrmOpportunityStage.Won or CrmOpportunityStage.Lost ? now : null,
                CreatedAt = now,
                UpdatedAt = now
            };

            _context.CrmOpportunities.Add(opp);
            _context.CrmInteractions.Add(new CrmInteraction
            {
                CustomerId = customer.Id,
                Type = CrmInteractionType.Note,
                Subject = $"Nouvelle opportunité : {opp.Title}",
                Content = $"Étape : {opp.Stage} · Revenu estimé : {opp.ExpectedRevenue:N2} {opp.Currency}",
                OccurredAt = now,
                CreatedByUserId = uid,
                CreatedByName = username,
                CreatedAt = now
            });

            await _context.SaveChangesAsync(cancellationToken);

            return Ok(new CrmOpportunityDto
            {
                Id = opp.Id,
                CustomerId = opp.CustomerId,
                CustomerName = customer.CompanyName,
                Title = opp.Title,
                Stage = opp.Stage,
                ExpectedRevenue = opp.ExpectedRevenue,
                Currency = opp.Currency,
                Probability = opp.Probability,
                ExpectedCloseDate = opp.ExpectedCloseDate,
                LeadSource = opp.LeadSource,
                OwnerUserId = opp.OwnerUserId,
                Notes = opp.Notes,
                LostReason = opp.LostReason,
                ClosedAt = opp.ClosedAt,
                CreatedAt = opp.CreatedAt,
                UpdatedAt = opp.UpdatedAt
            });
        }

        [HttpPut("{id:long}")]
        [Authorize(Policy = AdminPermissions.CrmPipeline)]
        public async Task<ActionResult<CrmOpportunityDto>> UpdateOpportunity(
            long id,
            [FromBody] UpsertCrmOpportunityRequest request,
            CancellationToken cancellationToken)
        {
            var opp = await _context.CrmOpportunities
                .Include(o => o.Customer)
                .Include(o => o.OwnerUser)
                .FirstOrDefaultAsync(o => o.Id == id && !o.IsDeleted, cancellationToken);

            if (opp == null)
                return NotFound(new { message = "Opportunité introuvable." });

            var now = DateTime.UtcNow;
            opp.Title = request.Title.Trim();
            opp.Stage = request.Stage;
            opp.ExpectedRevenue = request.ExpectedRevenue;
            opp.Currency = string.IsNullOrWhiteSpace(request.Currency) ? "TND" : request.Currency.Trim();
            opp.Probability = request.Probability;
            opp.ExpectedCloseDate = request.ExpectedCloseDate?.ToUniversalTime();
            opp.LeadSource = request.LeadSource;
            opp.OwnerUserId = request.OwnerUserId;
            opp.Notes = request.Notes?.Trim();
            opp.LostReason = request.LostReason?.Trim();
            opp.UpdatedAt = now;
            if (request.Stage is CrmOpportunityStage.Won or CrmOpportunityStage.Lost)
                opp.ClosedAt ??= now;
            else
                opp.ClosedAt = null;

            await _context.SaveChangesAsync(cancellationToken);

            return Ok(new CrmOpportunityDto
            {
                Id = opp.Id,
                CustomerId = opp.CustomerId,
                CustomerName = opp.Customer.CompanyName,
                Title = opp.Title,
                Stage = opp.Stage,
                ExpectedRevenue = opp.ExpectedRevenue,
                Currency = opp.Currency,
                Probability = opp.Probability,
                ExpectedCloseDate = opp.ExpectedCloseDate,
                LeadSource = opp.LeadSource,
                OwnerUserId = opp.OwnerUserId,
                OwnerName = opp.OwnerUser?.FullName ?? opp.OwnerUser?.Username,
                Notes = opp.Notes,
                LostReason = opp.LostReason,
                ClosedAt = opp.ClosedAt,
                CreatedAt = opp.CreatedAt,
                UpdatedAt = opp.UpdatedAt
            });
        }

        [HttpPatch("{id:long}/stage")]
        [Authorize(Policy = AdminPermissions.CrmPipeline)]
        public async Task<ActionResult<CrmOpportunityDto>> UpdateStage(
            long id,
            [FromBody] UpdateOpportunityStageRequest request,
            CancellationToken cancellationToken)
        {
            var opp = await _context.CrmOpportunities
                .Include(o => o.Customer)
                .Include(o => o.OwnerUser)
                .FirstOrDefaultAsync(o => o.Id == id && !o.IsDeleted, cancellationToken);

            if (opp == null)
                return NotFound(new { message = "Opportunité introuvable." });

            var (uid, username) = GetCurrentUser();
            var previousStage = opp.Stage;
            var now = DateTime.UtcNow;

            opp.Stage = request.Stage;
            opp.Probability = request.Probability ?? DefaultProbabilityForStage(request.Stage);
            if (!string.IsNullOrWhiteSpace(request.LostReason))
                opp.LostReason = request.LostReason.Trim();
            opp.ClosedAt = request.Stage is CrmOpportunityStage.Won or CrmOpportunityStage.Lost ? now : null;
            opp.UpdatedAt = now;

            if (previousStage != request.Stage)
            {
                _context.CrmInteractions.Add(new CrmInteraction
                {
                    CustomerId = opp.CustomerId,
                    OpportunityId = opp.Id,
                    Type = CrmInteractionType.StatusChange,
                    Subject = $"Pipeline '{opp.Title}' : {previousStage} → {request.Stage}",
                    Content = request.Stage == CrmOpportunityStage.Lost && !string.IsNullOrWhiteSpace(opp.LostReason)
                        ? $"Raison de perte : {opp.LostReason}"
                        : null,
                    OccurredAt = now,
                    CreatedByUserId = uid,
                    CreatedByName = username,
                    CreatedAt = now
                });
            }

            await _context.SaveChangesAsync(cancellationToken);

            return Ok(new CrmOpportunityDto
            {
                Id = opp.Id,
                CustomerId = opp.CustomerId,
                CustomerName = opp.Customer.CompanyName,
                Title = opp.Title,
                Stage = opp.Stage,
                ExpectedRevenue = opp.ExpectedRevenue,
                Currency = opp.Currency,
                Probability = opp.Probability,
                ExpectedCloseDate = opp.ExpectedCloseDate,
                LeadSource = opp.LeadSource,
                OwnerUserId = opp.OwnerUserId,
                OwnerName = opp.OwnerUser?.FullName ?? opp.OwnerUser?.Username,
                Notes = opp.Notes,
                LostReason = opp.LostReason,
                ClosedAt = opp.ClosedAt,
                CreatedAt = opp.CreatedAt,
                UpdatedAt = opp.UpdatedAt
            });
        }

        [HttpDelete("{id:long}")]
        [Authorize(Policy = AdminPermissions.CrmDelete)]
        public async Task<IActionResult> DeleteOpportunity(long id, CancellationToken cancellationToken)
        {
            var opp = await _context.CrmOpportunities.FirstOrDefaultAsync(o => o.Id == id && !o.IsDeleted, cancellationToken);
            if (opp == null)
                return NotFound(new { message = "Opportunité introuvable." });

            opp.IsDeleted = true;
            opp.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync(cancellationToken);
            return Ok(new { message = "Opportunité supprimée." });
        }

        private static int DefaultProbabilityForStage(CrmOpportunityStage stage) => stage switch
        {
            CrmOpportunityStage.NewLead => 15,
            CrmOpportunityStage.Qualified => 30,
            CrmOpportunityStage.DemoScheduled => 50,
            CrmOpportunityStage.ProposalSent => 70,
            CrmOpportunityStage.Negotiation => 85,
            CrmOpportunityStage.Won => 100,
            CrmOpportunityStage.Lost => 0,
            _ => 20
        };
    }
}
