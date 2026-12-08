using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.Categories;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.infrastructure.Core;
using ms.webapp.api.acya.infrastructure.Configurations.Audit;
using ms.webapp.api.acya.core.Entities.Notifications;
using ms.webapp.api.acya.core.Entities.Chantier;
using ms.webapp.api.acya.core.Entities.Production;

namespace ms.webapp.api.acya.infrastructure
{
  public class WoodAppContext : DbContext
  {
    private readonly TenantContext? _tenantContext;

    public string SchemaName => (_tenantContext != null && _tenantContext.IsEnabled) 
      ? _tenantContext.SchemaName 
      : "public";

    public WoodAppContext()
    {
    }

    public WoodAppContext(DbContextOptions<WoodAppContext> options) : base(options)
    {
    }

    public WoodAppContext(DbContextOptions<WoodAppContext> options, TenantContext tenantContext) : base(options)
    {
      _tenantContext = tenantContext;
    }

    protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
    {
      if (!optionsBuilder.IsConfigured)
      {
      }
    }

    public virtual DbSet<AppHealth> AppHealths { get; set; }
    public virtual DbSet<Parent> Parents { get; set; }
    public virtual DbSet<FirstChild> FirstChildren { get; set; }
    public virtual DbSet<SecondChild> SecondChildren { get; set; }
    public virtual DbSet<Person> Persons { get; set; }
    public virtual DbSet<AppUser> AppUsers { get; set; }
    public virtual DbSet<Bank> Banks { get; set; }
    public virtual DbSet<AppVariable> AppVariables { get; set; }
    public virtual DbSet<Article> Articles { get; set; }
    public virtual DbSet<SellPriceHistory> SellPricesHistories { get; set; }
    public virtual DbSet<PurchasePriceHistory> PurchasePriceHistories { get; set; }
    public virtual DbSet<SalesPriceHistory> SalesPriceHistories { get; set; }
    public virtual DbSet<Provider> Providers { get; set; }
    public virtual DbSet<Enterprise> Enterprises { get; set; }

    public virtual DbSet<SalesSite> SalesSites { get; set; }
    public virtual DbSet<CounterPart> CounterParts { get; set; }

    public virtual DbSet<Merchandise> Merchandises { get; set; }
    public virtual DbSet<Document> Documents { get; set; }

    public virtual DbSet<DocumentMerchandise> DocumentMerchandises { get; set; }

    public virtual DbSet<ListOfLength> ListOfLengths { get; set; }
    public virtual DbSet<QuantityMovement> QuantityMovements { get; set; }

    public virtual DbSet<Stock> Stocks { get; set; }

    public virtual DbSet<DocumentDocumentRelationship> DocumentDocumentRelationships { get; set; }
    public virtual DbSet<InvoiceBlLineAllocation> InvoiceBlLineAllocations { get; set; }

    public virtual DbSet<Transporter> Transporters { get; set; }
    public virtual DbSet<Vehicle> Vehicles { get; set; }
    public virtual DbSet<VehicleExpense> VehicleExpenses { get; set; }

    public virtual DbSet<StockTransfer> StockTransfers { get; set; }
    public virtual DbSet<HoldingTax> HoldingTaxes { get; set; }

    public DbSet<PendingNotification> PendingNotifications { get; set; }
    public DbSet<Payment> Payments { get; set; }
    public virtual DbSet<PaymentInstrument> PaymentInstruments { get; set; }
    public virtual DbSet<AccountLedger> AccountLedgers { get; set; }
    public virtual DbSet<EmployeeLeave> EmployeeLeaves { get; set; }
    public virtual DbSet<EmployeePayslip> EmployeePayslips { get; set; }
    public virtual DbSet<EmployeeAdvance> EmployeeAdvances { get; set; }
    public virtual DbSet<AppNotification> AppNotifications { get; set; }
    public virtual DbSet<DevicePushToken> DevicePushTokens { get; set; }
    public virtual DbSet<AuditLog> AuditLogs { get; set; }
    public virtual DbSet<ApprovalConfig> ApprovalConfigs { get; set; }
    public virtual DbSet<DocumentApproval> DocumentApprovals { get; set; }
    public virtual DbSet<PricingGrid> PricingGrids { get; set; }
    public virtual DbSet<BankDeposit> BankDeposits { get; set; }
    public virtual DbSet<BankTransaction> BankTransactions { get; set; }
    public virtual DbSet<CaisseMovement> CaisseMovements { get; set; }
    public virtual DbSet<ms.webapp.api.acya.core.Permissions.UserPermissions> UserPermissions { get; set; }

    // Chantier Module (Additive Domain Aggregate)
    public virtual DbSet<core.Entities.Chantier.Chantier> Chantiers { get; set; }
    public virtual DbSet<ChantierTeamMember> ChantierTeamMembers { get; set; }
    public virtual DbSet<ChantierPhase> ChantierPhases { get; set; }
    public virtual DbSet<ChantierTask> ChantierTasks { get; set; }
    public virtual DbSet<ChantierMaterialRequirement> ChantierMaterialRequirements { get; set; }
    public virtual DbSet<ChantierMaterialConsumption> ChantierMaterialConsumptions { get; set; }
    public virtual DbSet<ChantierProgressEntry> ChantierProgressEntries { get; set; }
    public virtual DbSet<ChantierAlert> ChantierAlerts { get; set; }
    public virtual DbSet<ChantierVehicleAssignment> ChantierVehicleAssignments { get; set; }
    public virtual DbSet<ChantierCaisseTransaction> ChantierCaisseTransactions { get; set; }

    // Production Module (Additive Domain Aggregate)
    public virtual DbSet<ProductionOrder> ProductionOrders { get; set; }
    public virtual DbSet<ProductionStep> ProductionSteps { get; set; }
    public virtual DbSet<ProductionInput> ProductionInputs { get; set; }
    public virtual DbSet<ProductionStepWorker> ProductionStepWorkers { get; set; }
    public virtual DbSet<ProductionStepWorkLog> ProductionStepWorkLogs { get; set; }
    public virtual DbSet<ProductionOtherWorkEntry> ProductionOtherWorkEntries { get; set; }

    // Mobile Application Releases, Builds & Firebase App Registry
    public virtual DbSet<MobileBuild> MobileBuilds { get; set; }
    public virtual DbSet<MobileRelease> MobileReleases { get; set; }
    public virtual DbSet<TenantFirebaseApp> TenantFirebaseApps { get; set; }

    // Inbound Customer Quote Requests (SOCOFEB Pilot)
    public virtual DbSet<InboundQuoteRequest> InboundQuoteRequests { get; set; }

    // Support & Help Desk Tickets
    public virtual DbSet<SupportTicket> SupportTickets { get; set; }

    // Vehicle Delivery Tracking
    public virtual DbSet<DeliveryTracking> DeliveryTrackings { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
      base.OnModelCreating(modelBuilder);

      // Set the dynamic default schema for this request context
      modelBuilder.HasDefaultSchema(SchemaName);

      modelBuilder.ApplyConfigurationsFromAssembly(System.Reflection.Assembly.GetExecutingAssembly());
    }
  }
}
