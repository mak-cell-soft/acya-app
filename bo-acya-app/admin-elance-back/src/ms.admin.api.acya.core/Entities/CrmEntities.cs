using ms.admin.api.acya.common.Enums;
using System;
using System.Collections.Generic;

namespace ms.admin.api.acya.core.Entities
{
    public class CrmCustomer
    {
        public long Id { get; set; }
        public string CompanyName { get; set; } = string.Empty;
        public CrmCustomerStatus Status { get; set; } = CrmCustomerStatus.Prospect;
        public CrmLeadSource LeadSource { get; set; } = CrmLeadSource.Other;
        public string? Industry { get; set; }
        public string? TaxId { get; set; }
        public string? Address { get; set; }
        public string? City { get; set; }
        public string? Governorate { get; set; }
        public string? Country { get; set; } = "Tunisie";
        public string? Website { get; set; }
        public long? EnterpriseId { get; set; }
        public long? OwnerUserId { get; set; }
        public string? InternalNotes { get; set; }
        public DateTime? ConvertedAt { get; set; }
        public bool IsDeleted { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

        public MasterEnterprise? Enterprise { get; set; }
        public SuperAdminUser? OwnerUser { get; set; }
        public ICollection<CrmContact> Contacts { get; set; } = new List<CrmContact>();
        public ICollection<CrmContactChannel> Channels { get; set; } = new List<CrmContactChannel>();
        public ICollection<CrmOpportunity> Opportunities { get; set; } = new List<CrmOpportunity>();
        public ICollection<CrmInteraction> Interactions { get; set; } = new List<CrmInteraction>();
        public ICollection<CrmActivity> Activities { get; set; } = new List<CrmActivity>();
    }

    public class CrmContact
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public string FirstName { get; set; } = string.Empty;
        public string LastName { get; set; } = string.Empty;
        public CrmContactRole Role { get; set; } = CrmContactRole.Manager;
        public string? JobTitle { get; set; }
        public string? Email { get; set; }
        public string? Phone { get; set; }
        public bool IsPrimary { get; set; }
        public string? Notes { get; set; }
        public bool IsDeleted { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public CrmCustomer Customer { get; set; } = null!;
    }

    public class CrmContactChannel
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public long? ContactId { get; set; }
        public CrmChannelType ChannelType { get; set; } = CrmChannelType.Phone;
        public string Value { get; set; } = string.Empty;
        public string? Label { get; set; }
        public bool IsPrimary { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public CrmCustomer Customer { get; set; } = null!;
        public CrmContact? Contact { get; set; }
    }

    public class CrmOpportunity
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public string Title { get; set; } = string.Empty;
        public CrmOpportunityStage Stage { get; set; } = CrmOpportunityStage.NewLead;
        public decimal ExpectedRevenue { get; set; }
        public string Currency { get; set; } = "TND";
        public int Probability { get; set; } = 20;
        public DateTime? ExpectedCloseDate { get; set; }
        public CrmLeadSource LeadSource { get; set; } = CrmLeadSource.Other;
        public long? OwnerUserId { get; set; }
        public string? Notes { get; set; }
        public string? LostReason { get; set; }
        public DateTime? ClosedAt { get; set; }
        public bool IsDeleted { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

        public CrmCustomer Customer { get; set; } = null!;
        public SuperAdminUser? OwnerUser { get; set; }
    }

    public class CrmInteraction
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public long? OpportunityId { get; set; }
        public long? ContactId { get; set; }
        public CrmInteractionType Type { get; set; } = CrmInteractionType.Note;
        public string Subject { get; set; } = string.Empty;
        public string? Content { get; set; }
        public DateTime OccurredAt { get; set; } = DateTime.UtcNow;
        public long? CreatedByUserId { get; set; }
        public string CreatedByName { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public CrmCustomer Customer { get; set; } = null!;
        public CrmOpportunity? Opportunity { get; set; }
        public CrmContact? Contact { get; set; }
        public SuperAdminUser? CreatedByUser { get; set; }
    }

    public class CrmActivity
    {
        public long Id { get; set; }
        public long CustomerId { get; set; }
        public long? OpportunityId { get; set; }
        public long? ContactId { get; set; }
        public CrmActivityType Type { get; set; } = CrmActivityType.Call;
        public string Title { get; set; } = string.Empty;
        public string? Description { get; set; }
        public DateTime DueDate { get; set; }
        public CrmActivityStatus Status { get; set; } = CrmActivityStatus.Pending;
        public CrmActivityPriority Priority { get; set; } = CrmActivityPriority.Medium;
        public long? AssignedToUserId { get; set; }
        public DateTime? CompletedAt { get; set; }
        public string? CompletionNotes { get; set; }
        public long? CreatedByUserId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public CrmCustomer Customer { get; set; } = null!;
        public CrmOpportunity? Opportunity { get; set; }
        public CrmContact? Contact { get; set; }
        public SuperAdminUser? AssignedToUser { get; set; }
        public SuperAdminUser? CreatedByUser { get; set; }
    }
}
