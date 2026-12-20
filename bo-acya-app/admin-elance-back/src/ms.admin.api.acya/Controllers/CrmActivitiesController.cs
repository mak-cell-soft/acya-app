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
    [Route("api/admin/crm/activities")]
    [Authorize(Policy = AdminPermissions.CrmRead)]
    public class CrmActivitiesController : ControllerBase
    {
        private readonly MasterDbContext _context;

        public CrmActivitiesController(MasterDbContext context)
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
        public async Task<ActionResult<List<CrmActivityDto>>> GetActivities(
            [FromQuery] long? customerId = null,
            [FromQuery] long? assignedToUserId = null,
            [FromQuery] CrmActivityStatus? status = null,
            [FromQuery] bool? overdueOnly = null,
            [FromQuery] bool mineOnly = false,
            CancellationToken cancellationToken = default)
        {
            var now = DateTime.UtcNow;
            var (currentUid, _) = GetCurrentUser();

            var query = _context.CrmActivities
                .AsNoTracking()
                .Include(a => a.Customer)
                .Include(a => a.Opportunity)
                .Include(a => a.Contact)
                .Include(a => a.AssignedToUser)
                .Where(a => !a.Customer.IsDeleted)
                .AsQueryable();

            if (customerId.HasValue)
                query = query.Where(a => a.CustomerId == customerId.Value);

            if (mineOnly && currentUid.HasValue)
                query = query.Where(a => a.AssignedToUserId == currentUid.Value);
            else if (assignedToUserId.HasValue)
                query = query.Where(a => a.AssignedToUserId == assignedToUserId.Value);

            if (status.HasValue)
                query = query.Where(a => a.Status == status.Value);

            if (overdueOnly == true)
                query = query.Where(a => a.Status == CrmActivityStatus.Pending && a.DueDate < now);

            var items = await query
                .OrderBy(a => a.Status)
                .ThenBy(a => a.DueDate)
                .Take(200)
                .Select(a => new CrmActivityDto
                {
                    Id = a.Id,
                    CustomerId = a.CustomerId,
                    CustomerName = a.Customer.CompanyName,
                    OpportunityId = a.OpportunityId,
                    OpportunityTitle = a.Opportunity != null ? a.Opportunity.Title : null,
                    ContactId = a.ContactId,
                    ContactName = a.Contact != null ? (a.Contact.FirstName + " " + a.Contact.LastName).Trim() : null,
                    Type = a.Type,
                    Title = a.Title,
                    Description = a.Description,
                    DueDate = a.DueDate,
                    Status = a.Status,
                    Priority = a.Priority,
                    AssignedToUserId = a.AssignedToUserId,
                    AssignedToName = a.AssignedToUser != null ? (a.AssignedToUser.FullName ?? a.AssignedToUser.Username) : null,
                    CompletedAt = a.CompletedAt,
                    CompletionNotes = a.CompletionNotes,
                    CreatedAt = a.CreatedAt
                })
                .ToListAsync(cancellationToken);

            return Ok(items);
        }

        [HttpPost]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<ActionResult<CrmActivityDto>> CreateActivity(
            [FromBody] UpsertCrmActivityRequest request,
            CancellationToken cancellationToken)
        {
            var customer = await _context.CrmCustomers.FirstOrDefaultAsync(c => c.Id == request.CustomerId && !c.IsDeleted, cancellationToken);
            if (customer == null)
                return NotFound(new { message = "Client CRM introuvable." });

            var (uid, _) = GetCurrentUser();
            var activity = new CrmActivity
            {
                CustomerId = request.CustomerId,
                OpportunityId = request.OpportunityId,
                ContactId = request.ContactId,
                Type = request.Type,
                Title = request.Title.Trim(),
                Description = request.Description?.Trim(),
                DueDate = request.DueDate.ToUniversalTime(),
                Status = CrmActivityStatus.Pending,
                Priority = request.Priority,
                AssignedToUserId = request.AssignedToUserId ?? uid,
                CreatedByUserId = uid,
                CreatedAt = DateTime.UtcNow
            };

            _context.CrmActivities.Add(activity);
            await _context.SaveChangesAsync(cancellationToken);

            var assignee = activity.AssignedToUserId.HasValue
                ? await _context.SuperAdminUsers.AsNoTracking().FirstOrDefaultAsync(u => u.Id == activity.AssignedToUserId.Value, cancellationToken)
                : null;

            return Ok(new CrmActivityDto
            {
                Id = activity.Id,
                CustomerId = activity.CustomerId,
                CustomerName = customer.CompanyName,
                OpportunityId = activity.OpportunityId,
                ContactId = activity.ContactId,
                Type = activity.Type,
                Title = activity.Title,
                Description = activity.Description,
                DueDate = activity.DueDate,
                Status = activity.Status,
                Priority = activity.Priority,
                AssignedToUserId = activity.AssignedToUserId,
                AssignedToName = assignee?.FullName ?? assignee?.Username,
                CreatedAt = activity.CreatedAt
            });
        }

        [HttpPatch("{id:long}/complete")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<ActionResult<CrmActivityDto>> CompleteActivity(
            long id,
            [FromBody] CompleteCrmActivityRequest request,
            CancellationToken cancellationToken)
        {
            var activity = await _context.CrmActivities
                .Include(a => a.Customer)
                .Include(a => a.AssignedToUser)
                .FirstOrDefaultAsync(a => a.Id == id, cancellationToken);

            if (activity == null)
                return NotFound(new { message = "Activité introuvable." });

            var (uid, username) = GetCurrentUser();
            var now = DateTime.UtcNow;

            activity.Status = request.Status;
            activity.CompletionNotes = request.CompletionNotes?.Trim();
            activity.CompletedAt = request.Status == CrmActivityStatus.Completed ? now : null;

            if (request.Status == CrmActivityStatus.Completed && request.LogInteraction)
            {
                var interactionType = activity.Type switch
                {
                    CrmActivityType.Call => CrmInteractionType.Call,
                    CrmActivityType.Meeting or CrmActivityType.Demo => CrmInteractionType.Meeting,
                    _ => CrmInteractionType.Note
                };

                _context.CrmInteractions.Add(new CrmInteraction
                {
                    CustomerId = activity.CustomerId,
                    OpportunityId = activity.OpportunityId,
                    ContactId = activity.ContactId,
                    Type = interactionType,
                    Subject = activity.Title,
                    Content = string.IsNullOrWhiteSpace(activity.CompletionNotes)
                        ? activity.Description
                        : activity.CompletionNotes,
                    OccurredAt = now,
                    CreatedByUserId = uid,
                    CreatedByName = username,
                    CreatedAt = now
                });
            }

            await _context.SaveChangesAsync(cancellationToken);

            return Ok(new CrmActivityDto
            {
                Id = activity.Id,
                CustomerId = activity.CustomerId,
                CustomerName = activity.Customer.CompanyName,
                OpportunityId = activity.OpportunityId,
                ContactId = activity.ContactId,
                Type = activity.Type,
                Title = activity.Title,
                Description = activity.Description,
                DueDate = activity.DueDate,
                Status = activity.Status,
                Priority = activity.Priority,
                AssignedToUserId = activity.AssignedToUserId,
                AssignedToName = activity.AssignedToUser?.FullName ?? activity.AssignedToUser?.Username,
                CompletedAt = activity.CompletedAt,
                CompletionNotes = activity.CompletionNotes,
                CreatedAt = activity.CreatedAt
            });
        }

        [HttpDelete("{id:long}")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<IActionResult> DeleteActivity(long id, CancellationToken cancellationToken)
        {
            var activity = await _context.CrmActivities.FirstOrDefaultAsync(a => a.Id == id, cancellationToken);
            if (activity == null)
                return NotFound(new { message = "Activité introuvable." });

            _context.CrmActivities.Remove(activity);
            await _context.SaveChangesAsync(cancellationToken);
            return Ok(new { message = "Activité supprimée." });
        }
    }
}
