using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using ms.admin.api.acya.common.Auth;
using ms.admin.api.acya.core.Interfaces;
using ms.admin.api.acya.infrastructure;
using ms.admin.api.acya.infrastructure.Repositories;
using ms.admin.api.acya.infrastructure.Services;
using ms.admin.api.acya.Services;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter());
    });
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddHttpClient();

// Configure DB Context
builder.Services.AddDbContext<MasterDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("MasterConnection")));

// Configure JWT Authentication
var jwtSecret = builder.Configuration["JwtSettings:Secret"] ?? throw new InvalidOperationException("JWT Secret is missing");
builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
        ValidateIssuer = true,
        ValidIssuer = builder.Configuration["JwtSettings:Issuer"],
        ValidateAudience = true,
        ValidAudience = builder.Configuration["JwtSettings:Audience"],
        ValidateLifetime = true,
        ClockSkew = TimeSpan.Zero
    };
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            if (string.IsNullOrEmpty(context.Token) && context.Request.Cookies.TryGetValue("admin_session_token", out var cookieToken))
            {
                context.Token = cookieToken;
            }
            return Task.CompletedTask;
        }
    };
});

// Authorization Policies (SUPER_ADMIN always passes all policies for zero regression)
builder.Services.AddAuthorization(options =>
{
    foreach (var perm in AdminPermissions.All)
    {
        var requiredPermission = perm;
        options.AddPolicy(requiredPermission, policy =>
            policy.RequireAuthenticatedUser()
                  .RequireAssertion(ctx =>
                      ctx.User.IsInRole(AdminRoles.SuperAdmin) ||
                      ctx.User.HasClaim("permission", requiredPermission)));
    }
});

// Services
builder.Services.AddScoped<TokenService>();
builder.Services.AddScoped<ITenantProvisioningService, TenantProvisioningService>();
builder.Services.AddScoped<BackupService>();
builder.Services.AddScoped<IBackupSettingsService, BackupSettingsService>();
builder.Services.AddSingleton<TenantRestoreConcurrencyGate>();
builder.Services.AddSingleton<ITenantRestoreCatalogProvider>(new FileTenantRestoreCatalogProvider());
builder.Services.AddScoped<ITenantRestoreExecutionBridge, HostCliTenantRestoreBridge>();
builder.Services.AddScoped<ITenantRestoreManagementService, TenantRestoreManagementService>();
builder.Services.AddHttpClient("SchedulerDaemon", client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
});
builder.Services.AddScoped<IProductionSchedulerBridge>(sp =>
{
    var config = sp.GetRequiredService<IConfiguration>();
    var daemonUrl = config["BackupScheduler:EndpointUrl"] ?? Environment.GetEnvironmentVariable("BACKUP_SCHEDULER_URL");
    var secret = config["BackupScheduler:Secret"] ?? Environment.GetEnvironmentVariable("BACKUP_SCHEDULER_SECRET") ?? "";

    if (!string.IsNullOrWhiteSpace(daemonUrl))
    {
        var httpClientFactory = sp.GetRequiredService<IHttpClientFactory>();
        var httpLogger = sp.GetRequiredService<ILogger<HttpProductionSchedulerBridge>>();
        return new HttpProductionSchedulerBridge(httpClientFactory.CreateClient("SchedulerDaemon"), daemonUrl, secret, httpLogger);
    }

    var cliLogger = sp.GetRequiredService<ILogger<HostCliProductionSchedulerBridge>>();
    return new HostCliProductionSchedulerBridge(cliLogger);
});
builder.Services.AddScoped<IBackupSchedulerManagementService, BackupSchedulerManagementService>();
builder.Services.AddScoped<IEmailService, EmailService>();
builder.Services.AddSingleton<ITenantAssetStorageService, TenantAssetStorageService>();
builder.Services.AddScoped<ISupportTicketAdminService, SupportTicketAdminService>();
builder.Services.AddScoped<ITenantBillingNotificationDispatcher, TenantBillingNotificationDispatcher>();
builder.Services.AddHostedService<SaaSLifecycleScheduler>();

// Repositories
builder.Services.AddScoped<IEnterpriseRepository, EnterpriseRepository>();

// Rate Limiting
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddFixedWindowLimiter("AuthLimiter", opt =>
    {
        opt.PermitLimit = 5;
        opt.Window = TimeSpan.FromMinutes(1);
        opt.QueueLimit = 0;
    });
});

// CORS
var allowedOriginsConfig = builder.Configuration["AllowedOrigins"] ?? "https://admin.acya.site;https://acya.site;http://localhost:3000;http://localhost:5002";
var allowedOrigins = allowedOriginsConfig.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

builder.Services.AddCors(options =>
{
    options.AddPolicy("ConfiguredCorsPolicy", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyMethod()
              .AllowAnyHeader()
              .AllowCredentials()
              .SetIsOriginAllowedToAllowWildcardSubdomains();
    });
});

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseHttpsRedirection();
app.UseCors("ConfiguredCorsPolicy");
app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

// Initialize Master Database
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<MasterDbContext>();
        DbInitializer.Initialize(context);
    }
    catch (Exception ex)
    {
        var logger = services.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "An error occurred while initializing the master registry database.");
    }
}

app.Run();
