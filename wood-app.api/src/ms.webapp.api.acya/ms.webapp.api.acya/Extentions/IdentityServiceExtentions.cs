using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;

namespace ms.webapp.api.acya.api.Extentions
{
  public static class IdentityServiceExtentions
  {
    public static IServiceCollection AddIdentityServices(this IServiceCollection services, IConfiguration config)
    {
      var JWTSetting = config.GetSection("JWTSettings");

      services.AddAuthentication(options =>
      {
        options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
        options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
        options.DefaultScheme = JwtBearerDefaults.AuthenticationScheme;
      }).AddJwtBearer(opt =>
      {
        opt.SaveToken = true;
        opt.RequireHttpsMetadata = config["ASPNETCORE_ENVIRONMENT"] == "Production" ? true : false;
        opt.TokenValidationParameters = new Microsoft.IdentityModel.Tokens.TokenValidationParameters
        {
          ValidateIssuer = true,
          ValidateAudience = true,
          ValidateLifetime = true,
          ValidateIssuerSigningKey = true,
          ValidAudience = JWTSetting["ValidAudience"],
          ValidIssuer = JWTSetting["ValidIssuer"],
          IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(config["JWTSettings:securityKey"] ?? config["TokenKey"]!)),
        };
        opt.Events = new JwtBearerEvents
        {
          OnMessageReceived = context =>
          {
            var accessToken = context.Request.Query["access_token"];
            var path = context.HttpContext.Request.Path;
            if (!string.IsNullOrEmpty(accessToken) && 
                (path.StartsWithSegments("/api/notificationHub") || path.StartsWithSegments("/notificationHub")))
            {
              context.Token = accessToken;
            }
            return Task.CompletedTask;
          }
        };
      });

      services.AddAuthorization(options =>
      {
          options.AddPolicy("RequireAdminRole", policy => policy.RequireRole("SuperAdmin", "Admin"));
          options.AddPolicy("RequirePlatformAdmin", policy =>
              policy.RequireAuthenticatedUser()
                    .RequireRole("SuperAdmin", "Admin")
                    .RequireAssertion(context =>
                        !string.IsNullOrWhiteSpace(context.User.FindFirst("impersonator")?.Value)));
          options.AddPolicy("MobileApp.CanView", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("MobileApp", "CanView")));
          options.AddPolicy("MobileApp.CanDownload", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("MobileApp", "CanDownload")));
          options.AddPolicy("MobileApp.CanManage", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("MobileApp", "CanManage")));
          options.AddPolicy("MobileApp.CanBuild", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("MobileApp", "CanBuild")));
          options.AddPolicy("Vehicles.CanRead", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Vehicles", "CanRead")));
          options.AddPolicy("Vehicles.CanAdd", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Vehicles", "CanAdd")));
          options.AddPolicy("Vehicles.CanUpdate", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Vehicles", "CanUpdate")));
          options.AddPolicy("Vehicles.CanDelete", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Vehicles", "CanDelete")));
          options.AddPolicy("Purchases.CanUpdate", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Purchases", "CanUpdate")));
          options.AddPolicy("Caisse.CanRead", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanRead")));
          options.AddPolicy("Caisse.CanAdd", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanAdd")));
          options.AddPolicy("Caisse.CanApprovisionner", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanApprovisionner")));
          options.AddPolicy("Caisse.CanRemiseCentrale", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanRemiseCentrale")));
          options.AddPolicy("Caisse.CanDepenseDivers", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanDepenseDivers")));
          options.AddPolicy("Caisse.CanInitSolde", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanInitSolde")));
          options.AddPolicy("Caisse.CanAutreEntree", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanAutreEntree")));
          options.AddPolicy("Caisse.CanReverse", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanReverse")));
          options.AddPolicy("Caisse.CanViewExpenseHistory", policy => policy.Requirements.Add(new ms.webapp.api.acya.PermissionsHelper.PermissionRequirement("Caisse", "CanViewExpenseHistory")));
      });

      services.AddScoped<Microsoft.AspNetCore.Authorization.IAuthorizationHandler, ms.webapp.api.acya.PermissionsHelper.PermissionHandler>();

      return services;
    }
  }
}
