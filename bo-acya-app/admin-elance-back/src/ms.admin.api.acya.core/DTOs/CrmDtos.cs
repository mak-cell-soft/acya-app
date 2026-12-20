using ms.admin.api.acya.common.Enums;
using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ms.admin.api.acya.core.DTOs
{
    public class CrmContactChannelDto
    {
        public long Id { get; set; }
        public long? ContactId { get; set; }
        public CrmChannelType ChannelType { get; set; }
        public string Value { get; set; } = string.Empty;
        public string? Label { get; set; }
        public bool IsPrimary { get; set; }
    }

    public class UpsertCrmChannelRequest
    {
        public long? ContactId { get; set; }
        public CrmChannelType ChannelType { get; set; } = CrmChannelType.Phone;
        [Required, MaxLength(255)]
        public string Value { get; set; } = string.Empty;
        [MaxLength(100)]
        public string? Label { get; set; }
        public bool IsPrimary { get; set; }
    }

    public class CrmContactDto
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public string FirstName { get; set; } = string.Empty;
        public string LastName { get; set; } = string.Empty;
        public string FullName => $"{FirstName} {LastName}".Trim();
        public CrmContactRole Role { get; set; }
        public string? JobTitle { get; set; }
        public string? Email { get; set; }
        public string? Phone { get; set; }
        public bool IsPrimary { get; set; }
        public string? Notes { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public class UpsertCrmContactRequest
    {
        [Required, MaxLength(120)]
        public string FirstName { get; set; } = string.Empty;
        [Required, MaxLength(120)]
        public string LastName { get; set; } = string.Empty;
        public CrmContactRole Role { get; set; } = CrmContactRole.Manager;
        [MaxLength(120)]
        public string? JobTitle { get; set; }
        [MaxLength(255)]
        public string? Email { get; set; }
        [MaxLength(60)]
        public string? Phone { get; set; }
        public bool IsPrimary { get; set; }
        [MaxLength(2000)]
        public string? Notes { get; set; }
    }

    public class CrmLinkedEnterpriseDto
    {
        public long Id { get; set; }
        public string Slug { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string Plan { get; set; } = string.Empty;
        public string Status { get; set; } = string.Empty;
        public bool IsActive { get; set; }
        public decimal PlanPrice { get; set; }
        public int MaxConnectedUsers { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? ActivatedAt { get; set; }
    }

    public class CrmCustomerListItemDto
    {
        public long Id { get; set; }
        public string CompanyName { get; set; } = string.Empty;
        public CrmCustomerStatus Status { get; set; }
        public CrmLeadSource LeadSource { get; set; }
        public string? Industry { get; set; }
        public string? City { get; set; }
        public string? Governorate { get; set; }
        public string? PrimaryEmail { get; set; }
        public string? PrimaryPhone { get; set; }
        public string? PrimaryContactName { get; set; }
        public long? EnterpriseId { get; set; }
        public string? EnterpriseSlug { get; set; }
        public string? EnterprisePlan { get; set; }
        public long? OwnerUserId { get; set; }
        public string? OwnerName { get; set; }
        public int ContactsCount { get; set; }
        public int OpenOpportunitiesCount { get; set; }
        public decimal OpenPipelineValue { get; set; }
        public int OverdueActivitiesCount { get; set; }
        public DateTime? ConvertedAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
    }

    public class CrmCustomerDetailDto
    {
        public long Id { get; set; }
        public string CompanyName { get; set; } = string.Empty;
        public CrmCustomerStatus Status { get; set; }
        public CrmLeadSource LeadSource { get; set; }
        public string? Industry { get; set; }
        public string? TaxId { get; set; }
        public string? Address { get; set; }
        public string? City { get; set; }
        public string? Governorate { get; set; }
        public string? Country { get; set; }
        public string? Website { get; set; }
        public long? EnterpriseId { get; set; }
        public CrmLinkedEnterpriseDto? Enterprise { get; set; }
        public long? OwnerUserId { get; set; }
        public string? OwnerName { get; set; }
        public string? InternalNotes { get; set; }
        public DateTime? ConvertedAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
        public List<CrmContactDto> Contacts { get; set; } = new();
        public List<CrmContactChannelDto> Channels { get; set; } = new();
        public List<CrmOpportunityDto> Opportunities { get; set; } = new();
        public List<CrmActivityDto> Activities { get; set; } = new();
    }

    public class UpsertCrmCustomerRequest
    {
        [Required, MaxLength(255)]
        public string CompanyName { get; set; } = string.Empty;
        public CrmCustomerStatus Status { get; set; } = CrmCustomerStatus.Prospect;
        public CrmLeadSource LeadSource { get; set; } = CrmLeadSource.Other;
        [MaxLength(120)]
        public string? Industry { get; set; }
        [MaxLength(100)]
        public string? TaxId { get; set; }
        [MaxLength(500)]
        public string? Address { get; set; }
        [MaxLength(120)]
        public string? City { get; set; }
        [MaxLength(120)]
        public string? Governorate { get; set; }
        [MaxLength(120)]
        public string? Country { get; set; }
        [MaxLength(255)]
        public string? Website { get; set; }
        public long? EnterpriseId { get; set; }
        public long? OwnerUserId { get; set; }
        [MaxLength(5000)]
        public string? InternalNotes { get; set; }
        public List<UpsertCrmChannelRequest>? InitialChannels { get; set; }
        public UpsertCrmContactRequest? InitialContact { get; set; }
    }

    public class LinkTenantRequest
    {
        [Required]
        public long EnterpriseId { get; set; }
        public bool MarkAsActive { get; set; } = true;
    }

    public class CrmOpportunityDto
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public string CustomerName { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public CrmOpportunityStage Stage { get; set; }
        public decimal ExpectedRevenue { get; set; }
        public string Currency { get; set; } = "TND";
        public int Probability { get; set; }
        public DateTime? ExpectedCloseDate { get; set; }
        public CrmLeadSource LeadSource { get; set; }
        public long? OwnerUserId { get; set; }
        public string? OwnerName { get; set; }
        public string? Notes { get; set; }
        public string? LostReason { get; set; }
        public DateTime? ClosedAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
    }

    public class UpsertCrmOpportunityRequest
    {
        [Required]
        public long CustomerId { get; set; }
        [Required, MaxLength(255)]
        public string Title { get; set; } = string.Empty;
        public CrmOpportunityStage Stage { get; set; } = CrmOpportunityStage.NewLead;
        public decimal ExpectedRevenue { get; set; }
        [MaxLength(10)]
        public string Currency { get; set; } = "TND";
        [Range(0, 100)]
        public int Probability { get; set; } = 20;
        public DateTime? ExpectedCloseDate { get; set; }
        public CrmLeadSource LeadSource { get; set; } = CrmLeadSource.Other;
        public long? OwnerUserId { get; set; }
        [MaxLength(4000)]
        public string? Notes { get; set; }
        [MaxLength(500)]
        public string? LostReason { get; set; }
    }

    public class UpdateOpportunityStageRequest
    {
        public CrmOpportunityStage Stage { get; set; }
        [Range(0, 100)]
        public int? Probability { get; set; }
        [MaxLength(500)]
        public string? LostReason { get; set; }
    }

    public class CrmInteractionDto
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public long? OpportunityId { get; set; }
        public long? ContactId { get; set; }
        public string? ContactName { get; set; }
        public CrmInteractionType Type { get; set; }
        public string Subject { get; set; } = string.Empty;
        public string? Content { get; set; }
        public DateTime OccurredAt { get; set; }
        public long? CreatedByUserId { get; set; }
        public string CreatedByName { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; }
    }

    public class CreateCrmInteractionRequest
    {
        public long? OpportunityId { get; set; }
        public long? ContactId { get; set; }
        public CrmInteractionType Type { get; set; } = CrmInteractionType.Note;
        [Required, MaxLength(255)]
        public string Subject { get; set; } = string.Empty;
        [MaxLength(5000)]
        public string? Content { get; set; }
        public DateTime? OccurredAt { get; set; }
    }

    public class CrmTimelineItemDto
    {
        public string Source { get; set; } = string.Empty; // Interaction | Activity | SupportTicket | AuditLog
        public string EventType { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public string? Description { get; set; }
        public string? Actor { get; set; }
        public string? Status { get; set; }
        public string? Reference { get; set; }
        public DateTime Timestamp { get; set; }
    }

    public class CrmActivityDto
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public string CustomerName { get; set; } = string.Empty;
        public long? OpportunityId { get; set; }
        public string? OpportunityTitle { get; set; }
        public long? ContactId { get; set; }
        public string? ContactName { get; set; }
        public CrmActivityType Type { get; set; }
        public string Title { get; set; } = string.Empty;
        public string? Description { get; set; }
        public DateTime DueDate { get; set; }
        public CrmActivityStatus Status { get; set; }
        public CrmActivityPriority Priority { get; set; }
        public bool IsOverdue => Status == CrmActivityStatus.Pending && DueDate < DateTime.UtcNow;
        public long? AssignedToUserId { get; set; }
        public string? AssignedToName { get; set; }
        public DateTime? CompletedAt { get; set; }
        public string? CompletionNotes { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public class UpsertCrmActivityRequest
    {
        [Required]
        public long CustomerId { get; set; }
        public long? OpportunityId { get; set; }
        public long? ContactId { get; set; }
        public CrmActivityType Type { get; set; } = CrmActivityType.Call;
        [Required, MaxLength(255)]
        public string Title { get; set; } = string.Empty;
        [MaxLength(4000)]
        public string? Description { get; set; }
        [Required]
        public DateTime DueDate { get; set; }
        public CrmActivityPriority Priority { get; set; } = CrmActivityPriority.Medium;
        public long? AssignedToUserId { get; set; }
    }

    public class CompleteCrmActivityRequest
    {
        public CrmActivityStatus Status { get; set; } = CrmActivityStatus.Completed;
        [MaxLength(4000)]
        public string? CompletionNotes { get; set; }
        public bool LogInteraction { get; set; } = true;
    }

    public class CrmPagedResult<T>
    {
        public int TotalCount { get; set; }
        public int Page { get; set; }
        public int PageSize { get; set; }
        public int TotalPages { get; set; }
        public List<T> Items { get; set; } = new();
    }

    public class CrmDashboardAnalyticsDto
    {
        public int TotalCustomers { get; set; }
        public int ActiveCustomers { get; set; }
        public int ProspectsCount { get; set; }
        public int InactiveCustomers { get; set; }
        public int FormerCustomers { get; set; }
        public int NewCustomersThisMonth { get; set; }
        public decimal LeadConversionRate { get; set; }
        public decimal TotalPipelineValue { get; set; }
        public decimal WeightedPipelineValue { get; set; }
        public int OpenOpportunitiesCount { get; set; }
        public int OverdueActivitiesCount { get; set; }
        public int PendingActivitiesCount { get; set; }
        public decimal MonthlyRecurringRevenue { get; set; }
        public int TotalTenants { get; set; }
        public int ActiveTenants { get; set; }
        public int PendingTenants { get; set; }
        public List<MonthlyGrowthPointDto> CustomerGrowthTrend { get; set; } = new();
        public List<LabelCountValueDto> PipelineByStage { get; set; } = new();
        public List<LabelCountValueDto> AcquisitionSources { get; set; } = new();
        public List<LabelCountValueDto> SupportTicketsByStatus { get; set; } = new();
        public List<CrmActivityDto> UpcomingOverdueActivities { get; set; } = new();
    }

    public class MonthlyGrowthPointDto
    {
        public string Month { get; set; } = string.Empty; // YYYY-MM
        public int NewCustomers { get; set; }
        public int Conversions { get; set; }
        public int CumulativeTotal { get; set; }
    }

    public class LabelCountValueDto
    {
        public string Label { get; set; } = string.Empty;
        public int Count { get; set; }
        public decimal Value { get; set; }
    }
}
