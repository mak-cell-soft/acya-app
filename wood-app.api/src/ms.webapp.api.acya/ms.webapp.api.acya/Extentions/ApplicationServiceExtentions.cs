using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using System.Text.Json.Serialization;
using ms.webapp.api.acya.Interfaces;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.api.Services;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.infrastructure.Configurations.Audit;
using ms.webapp.api.acya.Services;
using ms.webapp.api.acya.api.Services.tej;

namespace ms.webapp.api.acya.api.Extentions
{
  public static class ApplicationServiceExtentions
  {
    public static IServiceCollection AddApplicationServices(this IServiceCollection services, IConfiguration config)
    {
      #region Cors Policies
      var allowedOrigins = config["AllowedOrigins"]?.Split(';') ?? new[] { "https://localhost:4200" };
      services.AddCors(options => {
        options.AddPolicy("SignalRCors", policy => {
          policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod()
                .AllowCredentials();
        });
      });
      #endregion

      services.AddScoped<ITokenService, TokenService>();
      services.AddScoped<ITenantSessionService, TenantSessionService>();
      services.AddScoped<NotificationService>();
      services.AddScoped<AppHealthRepository>();
      services.AddScoped<ParentRepository>();
      services.AddScoped<FirstChildRepository>();
      services.AddScoped<SecondChildRepository>();
      services.AddScoped<AppUserRepository>();
      services.AddScoped<PersonRepository>();
      services.AddScoped<BankRepository>();
      services.AddScoped<AppVariableRepository>();
      services.AddScoped<ArticleRepository>();
      services.AddScoped<SellPriceHistoryRepository>();
      services.AddScoped<ProviderRepository>();
      services.AddScoped<EnterpriseRepository>();
      services.AddScoped<CounterPartRepository>();
      services.AddScoped<SalesSitesRepository>();
      services.AddScoped<MerchandiseRepository>();
      services.AddScoped<DocumentRepository>();
      services.AddScoped<DocumentMerchandiseRepository>();
      services.AddScoped<StockRepository>();
      services.AddScoped<DocumentDocumentRelationship>();
      services.AddScoped<TransporterRepository>();
      services.AddScoped<VehicleRepository>();
      services.AddScoped<VehicleExpenseRepository>();
      services.AddScoped<IDeliveryTrackingRepository, DeliveryTrackingRepository>();
      services.AddScoped<DeliveryTrackingRepository>();
      services.AddScoped<EmployeeLeaveRepository>();
      services.AddScoped<EmployeePayslipRepository>();
      services.AddScoped<EmployeeAdvanceRepository>();
      services.AddScoped<IChantierRepository, ChantierRepository>();
      services.AddScoped<ChantierRepository>();
      services.AddScoped<IProductionRepository, ProductionRepository>();
      services.AddScoped<ProductionRepository>();
      services.AddScoped<IProductionService, ProductionService>();
      services.AddScoped<IStockService, StockService>();
      services.AddScoped<IAccountService, AccountService>();
      services.AddScoped<IPaymentRepository, PaymentRepository>();
      services.AddScoped<IPaymentService, PaymentService>();
      services.AddScoped<IDocumentPaymentSummaryService, DocumentPaymentSummaryService>();
      services.AddScoped<IInvoicingService, InvoicingService>();
      services.AddScoped<IBalanceService, BalanceService>();
      services.AddScoped<IStockMovementService, StockMovementService>();
      services.AddScoped<IBankTransactionService, ms.webapp.api.acya.Services.BankTransactionService>();
      services.AddScoped<IAuditService, AuditService>();
      services.AddScoped<IAnalyticsService, AnalyticsService>();
      services.AddScoped<ISalaryCalculationService, SalaryCalculationService>();
      services.AddScoped<BankDepositRepository>();
      services.AddScoped<BankTransactionRepository>();
      services.AddScoped<CaisseMovementRepository>();
      services.AddSingleton<ICaisseLockProvider, PostgresCaisseLockProvider>();
      services.AddScoped<ICaisseService, CaisseService>();
      services.AddScoped<UserPermissionsRepository>();
      services.AddScoped<AuditTrailInterceptor>();

      // Notifications & Reminders (§5.19)
      services.Configure<ms.webapp.api.acya.api.Models.SmtpSettings>(config.GetSection("SmtpSettings"));
      services.Configure<ms.webapp.api.acya.api.Models.FirebaseSettings>(config.GetSection("Firebase"));
      services.AddScoped<IEmailService, EmailService>();
      services.AddSingleton<ms.webapp.api.acya.api.Services.Notifications.IFirebaseMessagingClient, ms.webapp.api.acya.api.Services.Notifications.FirebaseMessagingClient>();
      services.AddScoped<ms.webapp.api.acya.core.Interfaces.IFcmPushDispatcher, ms.webapp.api.acya.api.Services.Notifications.FcmPushDispatcher>();
      services.AddScoped<IAppNotificationService, AppNotificationService>();
      services.AddSingleton<IPasswordResetRateLimiter, InMemoryPasswordResetRateLimiter>();
      services.AddSingleton<IQuoteRequestRateLimiter, InMemoryQuoteRequestRateLimiter>();
      services.AddSingleton<IWorkspaceRecoveryRateLimiter, ms.webapp.api.acya.Services.InMemoryWorkspaceRecoveryRateLimiter>();
      services.AddSingleton<IDeviceTestPushRateLimiter, InMemoryDeviceTestPushRateLimiter>();
      services.AddScoped<IQuoteRequestService, QuoteRequestService>();
      services.AddScoped<ISupportTicketService, SupportTicketService>();
      services.AddScoped<IApprovalService, ApprovalService>();
      services.AddScoped<IPricingGridService, PricingGridService>();
      services.AddScoped<IImportService, ImportService>();
      services.AddScoped<IReportService, ReportService>();
      services.AddHttpClient<IExchangeRateService, ExchangeRateService>();

      // TEJ Integration Services
      services.Configure<TejConfig>(config.GetSection("Tej"));
      services.AddHttpClient<TejAuthService>(client => 
      {
          client.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36");
          client.DefaultRequestHeaders.Add("Accept", "application/json, text/plain, */*");
      })
      .ConfigurePrimaryHttpMessageHandler(sp =>
      {
          var tejConfig = sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<TejConfig>>().Value;
          var handler = new HttpClientHandler();
          if (!string.IsNullOrWhiteSpace(tejConfig.ProxyUrl))
          {
              handler.Proxy = new System.Net.WebProxy(tejConfig.ProxyUrl);
              handler.UseProxy = true;
          }
          return handler;
      });
      services.AddHttpClient<TejApiClient>(client => 
      {
          client.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36");
          client.DefaultRequestHeaders.Add("Accept", "application/json, text/plain, */*");
      })
      .ConfigurePrimaryHttpMessageHandler(sp =>
      {
          var tejConfig = sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<TejConfig>>().Value;
          var handler = new HttpClientHandler
          {
              CookieContainer = new System.Net.CookieContainer(),
              UseCookies = true
          };
          if (!string.IsNullOrWhiteSpace(tejConfig.ProxyUrl))
          {
              handler.Proxy = new System.Net.WebProxy(tejConfig.ProxyUrl);
              handler.UseProxy = true;
          }
          return handler;
      });
      services.AddScoped<TejFacade>();

      // Qwerty Accounting Integration Services
      services.AddScoped<ms.webapp.api.acya.core.Integrations.Qwerty.Interfaces.IQwertyDataProvider, ms.webapp.api.acya.Services.Integrations.Qwerty.QwertyDataProvider>();
      services.AddScoped<ms.webapp.api.acya.core.Integrations.Qwerty.Interfaces.IQwertyDataMapper, ms.webapp.api.acya.Services.Integrations.Qwerty.QwertyDataMapper>();

      // Mobile Release & Build Infrastructure
      services.AddSingleton<IMobileArtifactStorage, ms.webapp.api.acya.Services.Mobile.LocalFileSystemMobileArtifactStorage>();
      services.AddSingleton<IMobileDownloadTokenService, ms.webapp.api.acya.Services.Mobile.MobileDownloadTokenService>();
      services.AddSingleton<ms.webapp.api.acya.Services.Mobile.IGoogleTokenProvider, ms.webapp.api.acya.Services.Mobile.GoogleTokenProvider>();
      services.AddHttpClient<ms.webapp.api.acya.Services.Mobile.IFirebaseManagementApiClient, ms.webapp.api.acya.Services.Mobile.FirebaseManagementApiClient>();
      services.AddScoped<ms.webapp.api.acya.core.Interfaces.IFirebaseAppManagementService, ms.webapp.api.acya.Services.Mobile.FirebaseAppManagementService>();
      services.AddScoped<IMobileTenantConfigService, ms.webapp.api.acya.Services.Mobile.MobileTenantConfigService>();
      services.AddScoped<IMobileBuildService, ms.webapp.api.acya.Services.Mobile.MobileBuildService>();
      services.AddHttpClient<IGitHubBuildDispatcher, ms.webapp.api.acya.Services.Mobile.GitHubBuildDispatcher>();
      services.AddHttpClient<IN8nEmailService, ms.webapp.api.acya.Services.Mobile.N8nEmailService>();

      // Multi-Tenancy Registration
      var multiTenantEnabled = config.GetValue<bool>("MultiTenancy:Enabled");

      // Scoped services for multi-tenant mapping
      services.AddScoped<TenantContext>();
      services.AddScoped<ITenantResolver, SubdomainTenantResolver>();

      var masterConn = config.GetConnectionString("MasterConnection") 
                    ?? config.GetConnectionString("WoodAppContextConnection");
      if (!string.IsNullOrEmpty(masterConn))
      {
        services.AddDbContext<MasterDbContext>(options =>
          options.UseNpgsql(masterConn));
      }

      services.AddDbContext<WoodAppContext>((sp, options) =>
      {
        var tenantCtx = sp.GetRequiredService<TenantContext>();

        // Dynamically select target connection string
        string connectionString;
        if (multiTenantEnabled && tenantCtx.IsEnabled && !string.IsNullOrEmpty(tenantCtx.ConnectionString))
        {
          var connBuilder = new Npgsql.NpgsqlConnectionStringBuilder(tenantCtx.ConnectionString);
          if (!string.IsNullOrEmpty(tenantCtx.SchemaName))
          {
            connBuilder.SearchPath = tenantCtx.SchemaName;
          }
          connectionString = connBuilder.ToString();
        }
        else
        {
          connectionString = config.GetConnectionString("WoodAppContextConnection")!;
        }

        options.UseNpgsql(connectionString, npgsqlOptions =>
        {
          if (multiTenantEnabled && tenantCtx.IsEnabled && !string.IsNullOrEmpty(tenantCtx.SchemaName))
          {
            npgsqlOptions.MigrationsHistoryTable("__EFMigrationsHistory", tenantCtx.SchemaName);
          }
        });

        // If multi-tenant is enabled, swap out the cache key factory
        if (multiTenantEnabled)
        {
          options.ReplaceService<Microsoft.EntityFrameworkCore.Infrastructure.IModelCacheKeyFactory, TenantModelCacheKeyFactory>();
        }

        // Externalized audit treatment
        var auditInterceptor = sp.GetRequiredService<AuditTrailInterceptor>();
        options.AddInterceptors(auditInterceptor);

        // To avoid error Cannot write DateTime with Kind
        // = Local to PostgreSQL type 'timestamp with time zone',
        AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
      });

      return services;
    }
  }
}
