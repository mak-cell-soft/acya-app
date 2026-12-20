namespace ms.admin.api.acya.common.Enums
{
    public enum CrmCustomerStatus
    {
        Prospect = 0,
        Active = 1,
        Inactive = 2,
        Former = 3
    }

    public enum CrmLeadSource
    {
        Inbound = 0,
        Outbound = 1,
        Referral = 2,
        Partner = 3,
        Event = 4,
        Website = 5,
        SocialMedia = 6,
        Other = 7
    }

    public enum CrmContactRole
    {
        Manager = 0,
        Accountant = 1,
        Technical = 2,
        Commercial = 3,
        Operations = 4,
        Other = 5
    }

    public enum CrmChannelType
    {
        Phone = 0,
        Mobile = 1,
        WhatsApp = 2,
        Email = 3
    }

    public enum CrmOpportunityStage
    {
        NewLead = 0,
        Qualified = 1,
        DemoScheduled = 2,
        ProposalSent = 3,
        Negotiation = 4,
        Won = 5,
        Lost = 6
    }

    public enum CrmInteractionType
    {
        Call = 0,
        Meeting = 1,
        Note = 2,
        Email = 3,
        StatusChange = 4,
        Conversion = 5
    }

    public enum CrmActivityType
    {
        Call = 0,
        Meeting = 1,
        Task = 2,
        Reminder = 3,
        Demo = 4
    }

    public enum CrmActivityStatus
    {
        Pending = 0,
        Completed = 1,
        Cancelled = 2
    }

    public enum CrmActivityPriority
    {
        Low = 0,
        Medium = 1,
        High = 2
    }
}
