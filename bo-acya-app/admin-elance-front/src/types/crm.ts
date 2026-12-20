export type CrmCustomerStatus = "Prospect" | "Active" | "Inactive" | "Former";
export type CrmLeadSource =
  | "Inbound"
  | "Outbound"
  | "Referral"
  | "Partner"
  | "Event"
  | "Website"
  | "SocialMedia"
  | "Other";
export type CrmContactRole = "Manager" | "Accountant" | "Technical" | "Commercial" | "Operations" | "Other";
export type CrmChannelType = "Phone" | "Mobile" | "WhatsApp" | "Email";
export type CrmOpportunityStage =
  | "NewLead"
  | "Qualified"
  | "DemoScheduled"
  | "ProposalSent"
  | "Negotiation"
  | "Won"
  | "Lost";
export type CrmInteractionType = "Call" | "Meeting" | "Note" | "Email" | "StatusChange" | "Conversion";
export type CrmActivityType = "Call" | "Meeting" | "Task" | "Reminder" | "Demo";
export type CrmActivityStatus = "Pending" | "Completed" | "Cancelled";
export type CrmActivityPriority = "Low" | "Medium" | "High";

export interface CrmContactChannelDto {
  id: number;
  contactId?: number | null;
  channelType: CrmChannelType;
  value: string;
  label?: string | null;
  isPrimary: boolean;
}

export interface CrmContactDto {
  id: number;
  customerId: number;
  firstName: string;
  lastName: string;
  fullName: string;
  role: CrmContactRole;
  jobTitle?: string | null;
  email?: string | null;
  phone?: string | null;
  isPrimary: boolean;
  notes?: string | null;
  createdAt: string;
}

export interface CrmLinkedEnterpriseDto {
  id: number;
  slug: string;
  name: string;
  plan: string;
  status: string;
  isActive: boolean;
  planPrice: number;
  maxConnectedUsers: number;
  createdAt: string;
  activatedAt?: string | null;
}

export interface CrmCustomerListItemDto {
  id: number;
  companyName: string;
  status: CrmCustomerStatus;
  leadSource: CrmLeadSource;
  industry?: string | null;
  city?: string | null;
  governorate?: string | null;
  primaryEmail?: string | null;
  primaryPhone?: string | null;
  primaryContactName?: string | null;
  enterpriseId?: number | null;
  enterpriseSlug?: string | null;
  enterprisePlan?: string | null;
  ownerUserId?: number | null;
  ownerName?: string | null;
  contactsCount: number;
  openOpportunitiesCount: number;
  openPipelineValue: number;
  overdueActivitiesCount: number;
  convertedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmOpportunityDto {
  id: number;
  customerId: number;
  customerName: string;
  title: string;
  stage: CrmOpportunityStage;
  expectedRevenue: number;
  currency: string;
  probability: number;
  expectedCloseDate?: string | null;
  leadSource: CrmLeadSource;
  ownerUserId?: number | null;
  ownerName?: string | null;
  notes?: string | null;
  lostReason?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CrmActivityDto {
  id: number;
  customerId: number;
  customerName: string;
  opportunityId?: number | null;
  opportunityTitle?: string | null;
  contactId?: number | null;
  contactName?: string | null;
  type: CrmActivityType;
  title: string;
  description?: string | null;
  dueDate: string;
  status: CrmActivityStatus;
  priority: CrmActivityPriority;
  isOverdue: boolean;
  assignedToUserId?: number | null;
  assignedToName?: string | null;
  completedAt?: string | null;
  completionNotes?: string | null;
  createdAt: string;
}

export interface CrmCustomerDetailDto {
  id: number;
  companyName: string;
  status: CrmCustomerStatus;
  leadSource: CrmLeadSource;
  industry?: string | null;
  taxId?: string | null;
  address?: string | null;
  city?: string | null;
  governorate?: string | null;
  country?: string | null;
  website?: string | null;
  enterpriseId?: number | null;
  enterprise?: CrmLinkedEnterpriseDto | null;
  ownerUserId?: number | null;
  ownerName?: string | null;
  internalNotes?: string | null;
  convertedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  contacts: CrmContactDto[];
  channels: CrmContactChannelDto[];
  opportunities: CrmOpportunityDto[];
  activities: CrmActivityDto[];
}

export interface CrmTimelineItemDto {
  source: "Interaction" | "Activity" | "SupportTicket" | "AuditLog" | string;
  eventType: string;
  title: string;
  description?: string | null;
  actor?: string | null;
  status?: string | null;
  reference?: string | null;
  timestamp: string;
}

export interface CrmPagedResult<T> {
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  items: T[];
}

export interface MonthlyGrowthPointDto {
  month: string;
  newCustomers: number;
  conversions: number;
  cumulativeTotal: number;
}

export interface LabelCountValueDto {
  label: string;
  count: number;
  value: number;
}

export interface CrmDashboardAnalyticsDto {
  totalCustomers: number;
  activeCustomers: number;
  prospectsCount: number;
  inactiveCustomers: number;
  formerCustomers: number;
  newCustomersThisMonth: number;
  leadConversionRate: number;
  totalPipelineValue: number;
  weightedPipelineValue: number;
  openOpportunitiesCount: number;
  overdueActivitiesCount: number;
  pendingActivitiesCount: number;
  monthlyRecurringRevenue: number;
  totalTenants: number;
  activeTenants: number;
  pendingTenants: number;
  customerGrowthTrend: MonthlyGrowthPointDto[];
  pipelineByStage: LabelCountValueDto[];
  acquisitionSources: LabelCountValueDto[];
  supportTicketsByStatus: LabelCountValueDto[];
  upcomingOverdueActivities: CrmActivityDto[];
}

export interface AdminUserDto {
  id: number;
  username: string;
  fullName?: string | null;
  email?: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
  permissions: string[];
}

export interface AssignableUserDto {
  id: number;
  username: string;
  displayName: string;
  role: string;
}
