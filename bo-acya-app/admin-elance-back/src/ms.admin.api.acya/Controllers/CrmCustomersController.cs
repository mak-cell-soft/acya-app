using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.admin.api.acya.common.Auth;
using ms.admin.api.acya.common.Enums;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.core.Interfaces;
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
    [Route("api/admin/crm/customers")]
    [Authorize(Policy = AdminPermissions.CrmRead)]
    public class CrmCustomersController : ControllerBase
    {
        private readonly MasterDbContext _context;
        private readonly ISupportTicketAdminService _supportTicketService;

        public CrmCustomersController(
            MasterDbContext context,
            ISupportTicketAdminService supportTicketService)
        {
            _context = context;
            _supportTicketService = supportTicketService;
        }

        private (long? UserId, string Username) GetCurrentUser()
        {
            var idClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("sub")?.Value;
            long? uid = long.TryParse(idClaim, out var parsed) ? parsed : null;
            var name = User.Identity?.Name ?? User.FindFirst("unique_name")?.Value ?? "Admin";
            return (uid, name);
        }

        [HttpGet]
        public async Task<ActionResult<CrmPagedResult<CrmCustomerListItemDto>>> GetCustomers(
            [FromQuery] string? search = null,
            [FromQuery] CrmCustomerStatus? status = null,
            [FromQuery] CrmLeadSource? leadSource = null,
            [FromQuery] long? ownerUserId = null,
            [FromQuery] bool? hasTenant = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 25,
            CancellationToken cancellationToken = default)
        {
            page = page < 1 ? 1 : page;
            pageSize = pageSize is < 1 or > 100 ? 25 : pageSize;
            var now = DateTime.UtcNow;

            var query = _context.CrmCustomers
                .AsNoTracking()
                .Include(c => c.Enterprise)
                .Include(c => c.OwnerUser)
                .Include(c => c.Contacts)
                .Include(c => c.Channels)
                .Include(c => c.Opportunities)
                .Include(c => c.Activities)
                .Where(c => !c.IsDeleted)
                .AsQueryable();

            if (status.HasValue)
                query = query.Where(c => c.Status == status.Value);

            if (leadSource.HasValue)
                query = query.Where(c => c.LeadSource == leadSource.Value);

            if (ownerUserId.HasValue)
                query = query.Where(c => c.OwnerUserId == ownerUserId.Value);

            if (hasTenant.HasValue)
                query = hasTenant.Value
                    ? query.Where(c => c.EnterpriseId != null)
                    : query.Where(c => c.EnterpriseId == null);

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim().ToLower();
                query = query.Where(c =>
                    c.CompanyName.ToLower().Contains(term) ||
                    (c.City != null && c.City.ToLower().Contains(term)) ||
                    (c.Industry != null && c.Industry.ToLower().Contains(term)) ||
                    (c.TaxId != null && c.TaxId.ToLower().Contains(term)) ||
                    (c.Enterprise != null && c.Enterprise.Slug.ToLower().Contains(term)) ||
                    c.Channels.Any(ch => ch.Value.ToLower().Contains(term)) ||
                    c.Contacts.Any(ct => !ct.IsDeleted && (
                        ct.FirstName.ToLower().Contains(term) ||
                        ct.LastName.ToLower().Contains(term) ||
                        (ct.Email != null && ct.Email.ToLower().Contains(term)))));
            }

            var totalCount = await query.CountAsync(cancellationToken);
            var rows = await query
                .OrderByDescending(c => c.UpdatedAt)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync(cancellationToken);

            var openStages = new[]
            {
                CrmOpportunityStage.NewLead,
                CrmOpportunityStage.Qualified,
                CrmOpportunityStage.DemoScheduled,
                CrmOpportunityStage.ProposalSent,
                CrmOpportunityStage.Negotiation
            };

            var items = rows.Select(c =>
            {
                var activeContacts = c.Contacts.Where(ct => !ct.IsDeleted).ToList();
                var primaryContact = activeContacts.FirstOrDefault(ct => ct.IsPrimary) ?? activeContacts.FirstOrDefault();
                var primaryEmail = c.Channels.FirstOrDefault(ch => ch.ChannelType == CrmChannelType.Email && ch.IsPrimary)?.Value
                    ?? c.Channels.FirstOrDefault(ch => ch.ChannelType == CrmChannelType.Email)?.Value
                    ?? primaryContact?.Email
                    ?? c.Enterprise?.Email;
                var primaryPhone = c.Channels.FirstOrDefault(ch => ch.ChannelType != CrmChannelType.Email && ch.IsPrimary)?.Value
                    ?? c.Channels.FirstOrDefault(ch => ch.ChannelType != CrmChannelType.Email)?.Value
                    ?? primaryContact?.Phone
                    ?? c.Enterprise?.Phone;
                var openOpps = c.Opportunities.Where(o => !o.IsDeleted && openStages.Contains(o.Stage)).ToList();

                return new CrmCustomerListItemDto
                {
                    Id = c.Id,
                    CompanyName = c.CompanyName,
                    Status = c.Status,
                    LeadSource = c.LeadSource,
                    Industry = c.Industry,
                    City = c.City,
                    Governorate = c.Governorate,
                    PrimaryEmail = primaryEmail,
                    PrimaryPhone = primaryPhone,
                    PrimaryContactName = primaryContact != null ? $"{primaryContact.FirstName} {primaryContact.LastName}".Trim() : null,
                    EnterpriseId = c.EnterpriseId,
                    EnterpriseSlug = c.Enterprise?.Slug,
                    EnterprisePlan = c.Enterprise?.Plan.ToString(),
                    OwnerUserId = c.OwnerUserId,
                    OwnerName = c.OwnerUser?.FullName ?? c.OwnerUser?.Username,
                    ContactsCount = activeContacts.Count,
                    OpenOpportunitiesCount = openOpps.Count,
                    OpenPipelineValue = openOpps.Sum(o => o.ExpectedRevenue),
                    OverdueActivitiesCount = c.Activities.Count(a => a.Status == CrmActivityStatus.Pending && a.DueDate < now),
                    ConvertedAt = c.ConvertedAt,
                    CreatedAt = c.CreatedAt,
                    UpdatedAt = c.UpdatedAt
                };
            }).ToList();

            return Ok(new CrmPagedResult<CrmCustomerListItemDto>
            {
                TotalCount = totalCount,
                Page = page,
                PageSize = pageSize,
                TotalPages = (int)Math.Ceiling((double)totalCount / pageSize),
                Items = items
            });
        }

        [HttpGet("{id:long}")]
        public async Task<ActionResult<CrmCustomerDetailDto>> GetCustomer(long id, CancellationToken cancellationToken)
        {
            var customer = await _context.CrmCustomers
                .AsNoTracking()
                .Include(c => c.Enterprise)
                .Include(c => c.OwnerUser)
                .Include(c => c.Contacts)
                .Include(c => c.Channels)
                .Include(c => c.Opportunities).ThenInclude(o => o.OwnerUser)
                .Include(c => c.Activities).ThenInclude(a => a.AssignedToUser)
                .FirstOrDefaultAsync(c => c.Id == id && !c.IsDeleted, cancellationToken);

            if (customer == null)
                return NotFound(new { message = "Client CRM introuvable." });

            return Ok(MapDetail(customer));
        }

        [HttpPost]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<ActionResult<CrmCustomerDetailDto>> CreateCustomer(
            [FromBody] UpsertCrmCustomerRequest request,
            CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(request.CompanyName))
                return BadRequest(new { message = "Le nom de l'entreprise est obligatoire." });

            if (request.EnterpriseId.HasValue)
            {
                var alreadyLinked = await _context.CrmCustomers
                    .AnyAsync(c => !c.IsDeleted && c.EnterpriseId == request.EnterpriseId.Value, cancellationToken);
                if (alreadyLinked)
                    return BadRequest(new { message = "Ce tenant Élancé est déjà associé à un autre client CRM." });
            }

            var (uid, username) = GetCurrentUser();
            var now = DateTime.UtcNow;

            var customer = new CrmCustomer
            {
                CompanyName = request.CompanyName.Trim(),
                Status = request.Status,
                LeadSource = request.LeadSource,
                Industry = request.Industry?.Trim(),
                TaxId = request.TaxId?.Trim(),
                Address = request.Address?.Trim(),
                City = request.City?.Trim(),
                Governorate = request.Governorate?.Trim(),
                Country = string.IsNullOrWhiteSpace(request.Country) ? "Tunisie" : request.Country.Trim(),
                Website = request.Website?.Trim(),
                EnterpriseId = request.EnterpriseId,
                OwnerUserId = request.OwnerUserId ?? uid,
                InternalNotes = request.InternalNotes?.Trim(),
                ConvertedAt = request.EnterpriseId.HasValue ? now : null,
                CreatedAt = now,
                UpdatedAt = now
            };

            _context.CrmCustomers.Add(customer);
            await _context.SaveChangesAsync(cancellationToken);

            if (request.InitialChannels != null)
            {
                foreach (var ch in request.InitialChannels.Where(x => !string.IsNullOrWhiteSpace(x.Value)))
                {
                    _context.CrmContactChannels.Add(new CrmContactChannel
                    {
                        CustomerId = customer.Id,
                        ChannelType = ch.ChannelType,
                        Value = ch.Value.Trim(),
                        Label = ch.Label?.Trim(),
                        IsPrimary = ch.IsPrimary,
                        CreatedAt = now
                    });
                }
            }

            if (request.InitialContact != null && !string.IsNullOrWhiteSpace(request.InitialContact.FirstName))
            {
                _context.CrmContacts.Add(new CrmContact
                {
                    CustomerId = customer.Id,
                    FirstName = request.InitialContact.FirstName.Trim(),
                    LastName = request.InitialContact.LastName.Trim(),
                    Role = request.InitialContact.Role,
                    JobTitle = request.InitialContact.JobTitle?.Trim(),
                    Email = request.InitialContact.Email?.Trim(),
                    Phone = request.InitialContact.Phone?.Trim(),
                    IsPrimary = true,
                    Notes = request.InitialContact.Notes?.Trim(),
                    CreatedAt = now
                });
            }

            _context.CrmInteractions.Add(new CrmInteraction
            {
                CustomerId = customer.Id,
                Type = CrmInteractionType.StatusChange,
                Subject = "Création de la fiche CRM",
                Content = $"Statut initial : {customer.Status} · Source : {customer.LeadSource}",
                OccurredAt = now,
                CreatedByUserId = uid,
                CreatedByName = username,
                CreatedAt = now
            });

            _context.MasterAuditLogs.Add(new MasterAuditLog
            {
                TenantId = customer.EnterpriseId,
                Action = "CRM_CUSTOMER_CREATED",
                Details = $"Client CRM '{customer.CompanyName}' créé ({customer.Status}).",
                PerformedBy = username,
                Timestamp = now
            });

            await _context.SaveChangesAsync(cancellationToken);

            return await GetCustomer(customer.Id, cancellationToken);
        }

        [HttpPut("{id:long}")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<ActionResult<CrmCustomerDetailDto>> UpdateCustomer(
            long id,
            [FromBody] UpsertCrmCustomerRequest request,
            CancellationToken cancellationToken)
        {
            var customer = await _context.CrmCustomers
                .FirstOrDefaultAsync(c => c.Id == id && !c.IsDeleted, cancellationToken);

            if (customer == null)
                return NotFound(new { message = "Client CRM introuvable." });

            if (string.IsNullOrWhiteSpace(request.CompanyName))
                return BadRequest(new { message = "Le nom de l'entreprise est obligatoire." });

            var (uid, username) = GetCurrentUser();
            var previousStatus = customer.Status;
            var now = DateTime.UtcNow;

            customer.CompanyName = request.CompanyName.Trim();
            customer.Status = request.Status;
            customer.LeadSource = request.LeadSource;
            customer.Industry = request.Industry?.Trim();
            customer.TaxId = request.TaxId?.Trim();
            customer.Address = request.Address?.Trim();
            customer.City = request.City?.Trim();
            customer.Governorate = request.Governorate?.Trim();
            customer.Country = string.IsNullOrWhiteSpace(request.Country) ? "Tunisie" : request.Country.Trim();
            customer.Website = request.Website?.Trim();
            customer.OwnerUserId = request.OwnerUserId;
            customer.InternalNotes = request.InternalNotes?.Trim();
            customer.UpdatedAt = now;

            if (previousStatus != request.Status)
            {
                if (previousStatus == CrmCustomerStatus.Prospect && request.Status == CrmCustomerStatus.Active && !customer.ConvertedAt.HasValue)
                {
                    customer.ConvertedAt = now;
                }

                _context.CrmInteractions.Add(new CrmInteraction
                {
                    CustomerId = customer.Id,
                    Type = CrmInteractionType.StatusChange,
                    Subject = $"Changement de statut : {previousStatus} → {request.Status}",
                    OccurredAt = now,
                    CreatedByUserId = uid,
                    CreatedByName = username,
                    CreatedAt = now
                });
            }

            await _context.SaveChangesAsync(cancellationToken);
            return await GetCustomer(customer.Id, cancellationToken);
        }

        [HttpDelete("{id:long}")]
        [Authorize(Policy = AdminPermissions.CrmDelete)]
        public async Task<IActionResult> DeleteCustomer(long id, CancellationToken cancellationToken)
        {
            var customer = await _context.CrmCustomers.FirstOrDefaultAsync(c => c.Id == id && !c.IsDeleted, cancellationToken);
            if (customer == null)
                return NotFound(new { message = "Client CRM introuvable." });

            var (_, username) = GetCurrentUser();
            customer.IsDeleted = true;
            customer.UpdatedAt = DateTime.UtcNow;

            _context.MasterAuditLogs.Add(new MasterAuditLog
            {
                TenantId = customer.EnterpriseId,
                Action = "CRM_CUSTOMER_DELETED",
                Details = $"Client CRM '{customer.CompanyName}' archivé.",
                PerformedBy = username,
                Timestamp = DateTime.UtcNow
            });

            await _context.SaveChangesAsync(cancellationToken);
            return Ok(new { message = "Client CRM supprimé." });
        }

        [HttpPost("{id:long}/link-tenant")]
        [Authorize(Policy = AdminPermissions.CrmConvert)]
        public async Task<ActionResult<CrmCustomerDetailDto>> LinkTenant(
            long id,
            [FromBody] LinkTenantRequest request,
            CancellationToken cancellationToken)
        {
            var customer = await _context.CrmCustomers.FirstOrDefaultAsync(c => c.Id == id && !c.IsDeleted, cancellationToken);
            if (customer == null)
                return NotFound(new { message = "Client CRM introuvable." });

            var enterprise = await _context.Enterprises.FirstOrDefaultAsync(e => e.Id == request.EnterpriseId, cancellationToken);
            if (enterprise == null)
                return NotFound(new { message = "Tenant Élancé introuvable." });

            var conflict = await _context.CrmCustomers
                .AnyAsync(c => !c.IsDeleted && c.Id != id && c.EnterpriseId == request.EnterpriseId, cancellationToken);
            if (conflict)
                return BadRequest(new { message = "Ce tenant Élancé est déjà lié à un autre client CRM." });

            var (uid, username) = GetCurrentUser();
            var now = DateTime.UtcNow;

            customer.EnterpriseId = enterprise.Id;
            if (request.MarkAsActive)
                customer.Status = CrmCustomerStatus.Active;
            customer.ConvertedAt ??= now;
            customer.UpdatedAt = now;

            _context.CrmInteractions.Add(new CrmInteraction
            {
                CustomerId = customer.Id,
                Type = CrmInteractionType.Conversion,
                Subject = $"Conversion vers tenant Élancé ({enterprise.Slug})",
                Content = $"Associé au tenant '{enterprise.Name}' (Plan {enterprise.Plan}).",
                OccurredAt = now,
                CreatedByUserId = uid,
                CreatedByName = username,
                CreatedAt = now
            });

            _context.MasterAuditLogs.Add(new MasterAuditLog
            {
                TenantId = enterprise.Id,
                Action = "CRM_PROSPECT_CONVERTED",
                Details = $"Client CRM '{customer.CompanyName}' associé au tenant '{enterprise.Slug}'.",
                PerformedBy = username,
                Timestamp = now
            });

            await _context.SaveChangesAsync(cancellationToken);
            return await GetCustomer(customer.Id, cancellationToken);
        }

        // ── Contacts ────────────────────────────────────────────────────────────
        [HttpPost("{customerId:long}/contacts")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<ActionResult<CrmContactDto>> AddContact(
            long customerId,
            [FromBody] UpsertCrmContactRequest request,
            CancellationToken cancellationToken)
        {
            var exists = await _context.CrmCustomers.AnyAsync(c => c.Id == customerId && !c.IsDeleted, cancellationToken);
            if (!exists) return NotFound(new { message = "Client CRM introuvable." });

            if (request.IsPrimary)
            {
                var existingPrimary = await _context.CrmContacts
                    .Where(c => c.CustomerId == customerId && !c.IsDeleted && c.IsPrimary)
                    .ToListAsync(cancellationToken);
                existingPrimary.ForEach(c => c.IsPrimary = false);
            }

            var contact = new CrmContact
            {
                CustomerId = customerId,
                FirstName = request.FirstName.Trim(),
                LastName = request.LastName.Trim(),
                Role = request.Role,
                JobTitle = request.JobTitle?.Trim(),
                Email = request.Email?.Trim(),
                Phone = request.Phone?.Trim(),
                IsPrimary = request.IsPrimary,
                Notes = request.Notes?.Trim(),
                CreatedAt = DateTime.UtcNow
            };

            _context.CrmContacts.Add(contact);
            await _context.SaveChangesAsync(cancellationToken);

            return Ok(MapContact(contact));
        }

        [HttpPut("{customerId:long}/contacts/{contactId:long}")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<ActionResult<CrmContactDto>> UpdateContact(
            long customerId,
            long contactId,
            [FromBody] UpsertCrmContactRequest request,
            CancellationToken cancellationToken)
        {
            var contact = await _context.CrmContacts
                .FirstOrDefaultAsync(c => c.Id == contactId && c.CustomerId == customerId && !c.IsDeleted, cancellationToken);
            if (contact == null) return NotFound(new { message = "Contact introuvable." });

            if (request.IsPrimary)
            {
                var others = await _context.CrmContacts
                    .Where(c => c.CustomerId == customerId && c.Id != contactId && !c.IsDeleted && c.IsPrimary)
                    .ToListAsync(cancellationToken);
                others.ForEach(c => c.IsPrimary = false);
            }

            contact.FirstName = request.FirstName.Trim();
            contact.LastName = request.LastName.Trim();
            contact.Role = request.Role;
            contact.JobTitle = request.JobTitle?.Trim();
            contact.Email = request.Email?.Trim();
            contact.Phone = request.Phone?.Trim();
            contact.IsPrimary = request.IsPrimary;
            contact.Notes = request.Notes?.Trim();

            await _context.SaveChangesAsync(cancellationToken);
            return Ok(MapContact(contact));
        }

        [HttpDelete("{customerId:long}/contacts/{contactId:long}")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<IActionResult> DeleteContact(long customerId, long contactId, CancellationToken cancellationToken)
        {
            var contact = await _context.CrmContacts
                .FirstOrDefaultAsync(c => c.Id == contactId && c.CustomerId == customerId && !c.IsDeleted, cancellationToken);
            if (contact == null) return NotFound(new { message = "Contact introuvable." });

            contact.IsDeleted = true;
            await _context.SaveChangesAsync(cancellationToken);
            return Ok(new { message = "Contact supprimé." });
        }

        // ── Contact Channels (Multiple Phones / Emails) ─────────────────────────
        [HttpPost("{customerId:long}/channels")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<ActionResult<CrmContactChannelDto>> AddChannel(
            long customerId,
            [FromBody] UpsertCrmChannelRequest request,
            CancellationToken cancellationToken)
        {
            var exists = await _context.CrmCustomers.AnyAsync(c => c.Id == customerId && !c.IsDeleted, cancellationToken);
            if (!exists) return NotFound(new { message = "Client CRM introuvable." });

            if (string.IsNullOrWhiteSpace(request.Value))
                return BadRequest(new { message = "La valeur du canal est obligatoire." });

            if (request.IsPrimary)
            {
                var isEmail = request.ChannelType == CrmChannelType.Email;
                var others = await _context.CrmContactChannels
                    .Where(ch => ch.CustomerId == customerId && ch.IsPrimary && (isEmail ? ch.ChannelType == CrmChannelType.Email : ch.ChannelType != CrmChannelType.Email))
                    .ToListAsync(cancellationToken);
                others.ForEach(o => o.IsPrimary = false);
            }

            var channel = new CrmContactChannel
            {
                CustomerId = customerId,
                ContactId = request.ContactId,
                ChannelType = request.ChannelType,
                Value = request.Value.Trim(),
                Label = request.Label?.Trim(),
                IsPrimary = request.IsPrimary,
                CreatedAt = DateTime.UtcNow
            };

            _context.CrmContactChannels.Add(channel);
            await _context.SaveChangesAsync(cancellationToken);

            return Ok(new CrmContactChannelDto
            {
                Id = channel.Id,
                ContactId = channel.ContactId,
                ChannelType = channel.ChannelType,
                Value = channel.Value,
                Label = channel.Label,
                IsPrimary = channel.IsPrimary
            });
        }

        [HttpDelete("{customerId:long}/channels/{channelId:long}")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<IActionResult> DeleteChannel(long customerId, long channelId, CancellationToken cancellationToken)
        {
            var channel = await _context.CrmContactChannels
                .FirstOrDefaultAsync(ch => ch.Id == channelId && ch.CustomerId == customerId, cancellationToken);
            if (channel == null) return NotFound(new { message = "Canal introuvable." });

            _context.CrmContactChannels.Remove(channel);
            await _context.SaveChangesAsync(cancellationToken);
            return Ok(new { message = "Canal supprimé." });
        }

        // ── Interactions & Unified 360° Timeline ────────────────────────────────
        [HttpPost("{customerId:long}/interactions")]
        [Authorize(Policy = AdminPermissions.CrmWrite)]
        public async Task<ActionResult<CrmInteractionDto>> AddInteraction(
            long customerId,
            [FromBody] CreateCrmInteractionRequest request,
            CancellationToken cancellationToken)
        {
            var customer = await _context.CrmCustomers.FirstOrDefaultAsync(c => c.Id == customerId && !c.IsDeleted, cancellationToken);
            if (customer == null) return NotFound(new { message = "Client CRM introuvable." });

            var (uid, username) = GetCurrentUser();
            var now = DateTime.UtcNow;

            var interaction = new CrmInteraction
            {
                CustomerId = customerId,
                OpportunityId = request.OpportunityId,
                ContactId = request.ContactId,
                Type = request.Type,
                Subject = request.Subject.Trim(),
                Content = request.Content?.Trim(),
                OccurredAt = request.OccurredAt?.ToUniversalTime() ?? now,
                CreatedByUserId = uid,
                CreatedByName = username,
                CreatedAt = now
            };

            customer.UpdatedAt = now;
            _context.CrmInteractions.Add(interaction);
            await _context.SaveChangesAsync(cancellationToken);

            return Ok(new CrmInteractionDto
            {
                Id = interaction.Id,
                CustomerId = interaction.CustomerId,
                OpportunityId = interaction.OpportunityId,
                ContactId = interaction.ContactId,
                Type = interaction.Type,
                Subject = interaction.Subject,
                Content = interaction.Content,
                OccurredAt = interaction.OccurredAt,
                CreatedByUserId = interaction.CreatedByUserId,
                CreatedByName = interaction.CreatedByName,
                CreatedAt = interaction.CreatedAt
            });
        }

        [HttpGet("{customerId:long}/timeline")]
        public async Task<ActionResult<List<CrmTimelineItemDto>>> GetTimeline(
            long customerId,
            CancellationToken cancellationToken)
        {
            var customer = await _context.CrmCustomers
                .AsNoTracking()
                .Include(c => c.Enterprise)
                .FirstOrDefaultAsync(c => c.Id == customerId && !c.IsDeleted, cancellationToken);

            if (customer == null)
                return NotFound(new { message = "Client CRM introuvable." });

            var timeline = new List<CrmTimelineItemDto>();

            var interactions = await _context.CrmInteractions
                .AsNoTracking()
                .Where(i => i.CustomerId == customerId)
                .OrderByDescending(i => i.OccurredAt)
                .Take(100)
                .ToListAsync(cancellationToken);

            timeline.AddRange(interactions.Select(i => new CrmTimelineItemDto
            {
                Source = "Interaction",
                EventType = i.Type.ToString(),
                Title = i.Subject,
                Description = i.Content,
                Actor = i.CreatedByName,
                Timestamp = i.OccurredAt
            }));

            var completedActivities = await _context.CrmActivities
                .AsNoTracking()
                .Include(a => a.AssignedToUser)
                .Where(a => a.CustomerId == customerId && a.Status == CrmActivityStatus.Completed)
                .OrderByDescending(a => a.CompletedAt ?? a.DueDate)
                .Take(50)
                .ToListAsync(cancellationToken);

            timeline.AddRange(completedActivities.Select(a => new CrmTimelineItemDto
            {
                Source = "Activity",
                EventType = a.Type.ToString(),
                Title = a.Title,
                Description = a.CompletionNotes ?? a.Description,
                Actor = a.AssignedToUser?.FullName ?? a.AssignedToUser?.Username,
                Status = a.Status.ToString(),
                Timestamp = a.CompletedAt ?? a.DueDate
            }));

            if (customer.Enterprise != null)
            {
                var auditLogs = await _context.MasterAuditLogs
                    .AsNoTracking()
                    .Where(l => l.TenantId == customer.Enterprise.Id)
                    .OrderByDescending(l => l.Timestamp)
                    .Take(30)
                    .ToListAsync(cancellationToken);

                timeline.AddRange(auditLogs.Select(l => new CrmTimelineItemDto
                {
                    Source = "AuditLog",
                    EventType = l.Action,
                    Title = l.Action,
                    Description = l.Details,
                    Actor = l.PerformedBy,
                    Timestamp = l.Timestamp
                }));

                // Reuse existing cross-tenant SupportTicketAdminService
                var tickets = await _supportTicketService.GetTicketsAsync(new SupportTicketFilterDto
                {
                    TenantSlug = customer.Enterprise.Slug,
                    Page = 1,
                    PageSize = 30
                }, cancellationToken);

                timeline.AddRange(tickets.Items.Select(t => new CrmTimelineItemDto
                {
                    Source = "SupportTicket",
                    EventType = t.Priority,
                    Title = t.Subject,
                    Description = $"{t.Category} · {t.UserFullName}",
                    Actor = t.UserFullName,
                    Status = t.Status,
                    Reference = t.TicketReference,
                    Timestamp = t.CreatedAt
                }));
            }

            return Ok(timeline.OrderByDescending(x => x.Timestamp).Take(150).ToList());
        }

        private static CrmContactDto MapContact(CrmContact c) => new()
        {
            Id = c.Id,
            CustomerId = c.CustomerId,
            FirstName = c.FirstName,
            LastName = c.LastName,
            Role = c.Role,
            JobTitle = c.JobTitle,
            Email = c.Email,
            Phone = c.Phone,
            IsPrimary = c.IsPrimary,
            Notes = c.Notes,
            CreatedAt = c.CreatedAt
        };

        private static CrmCustomerDetailDto MapDetail(CrmCustomer c) => new()
        {
            Id = c.Id,
            CompanyName = c.CompanyName,
            Status = c.Status,
            LeadSource = c.LeadSource,
            Industry = c.Industry,
            TaxId = c.TaxId,
            Address = c.Address,
            City = c.City,
            Governorate = c.Governorate,
            Country = c.Country,
            Website = c.Website,
            EnterpriseId = c.EnterpriseId,
            Enterprise = c.Enterprise == null ? null : new CrmLinkedEnterpriseDto
            {
                Id = c.Enterprise.Id,
                Slug = c.Enterprise.Slug,
                Name = c.Enterprise.Name,
                Plan = c.Enterprise.Plan.ToString(),
                Status = c.Enterprise.Status.ToString(),
                IsActive = c.Enterprise.IsActive,
                PlanPrice = c.Enterprise.PlanPrice,
                MaxConnectedUsers = c.Enterprise.MaxConnectedUsers,
                CreatedAt = c.Enterprise.CreatedAt,
                ActivatedAt = c.Enterprise.ActivatedAt
            },
            OwnerUserId = c.OwnerUserId,
            OwnerName = c.OwnerUser?.FullName ?? c.OwnerUser?.Username,
            InternalNotes = c.InternalNotes,
            ConvertedAt = c.ConvertedAt,
            CreatedAt = c.CreatedAt,
            UpdatedAt = c.UpdatedAt,
            Contacts = c.Contacts.Where(ct => !ct.IsDeleted).OrderByDescending(ct => ct.IsPrimary).ThenBy(ct => ct.FirstName).Select(MapContact).ToList(),
            Channels = c.Channels.OrderByDescending(ch => ch.IsPrimary).ThenBy(ch => ch.ChannelType).Select(ch => new CrmContactChannelDto
            {
                Id = ch.Id,
                ContactId = ch.ContactId,
                ChannelType = ch.ChannelType,
                Value = ch.Value,
                Label = ch.Label,
                IsPrimary = ch.IsPrimary
            }).ToList(),
            Opportunities = c.Opportunities.Where(o => !o.IsDeleted).OrderByDescending(o => o.UpdatedAt).Select(o => new CrmOpportunityDto
            {
                Id = o.Id,
                CustomerId = o.CustomerId,
                CustomerName = c.CompanyName,
                Title = o.Title,
                Stage = o.Stage,
                ExpectedRevenue = o.ExpectedRevenue,
                Currency = o.Currency,
                Probability = o.Probability,
                ExpectedCloseDate = o.ExpectedCloseDate,
                LeadSource = o.LeadSource,
                OwnerUserId = o.OwnerUserId,
                OwnerName = o.OwnerUser?.FullName ?? o.OwnerUser?.Username,
                Notes = o.Notes,
                LostReason = o.LostReason,
                ClosedAt = o.ClosedAt,
                CreatedAt = o.CreatedAt,
                UpdatedAt = o.UpdatedAt
            }).ToList(),
            Activities = c.Activities.OrderBy(a => a.Status).ThenBy(a => a.DueDate).Select(a => new CrmActivityDto
            {
                Id = a.Id,
                CustomerId = a.CustomerId,
                CustomerName = c.CompanyName,
                OpportunityId = a.OpportunityId,
                ContactId = a.ContactId,
                Type = a.Type,
                Title = a.Title,
                Description = a.Description,
                DueDate = a.DueDate,
                Status = a.Status,
                Priority = a.Priority,
                AssignedToUserId = a.AssignedToUserId,
                AssignedToName = a.AssignedToUser?.FullName ?? a.AssignedToUser?.Username,
                CompletedAt = a.CompletedAt,
                CompletionNotes = a.CompletionNotes,
                CreatedAt = a.CreatedAt
            }).ToList()
        };
    }
}
