using System;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ms.webapp.api.acya.Attributes
{
    /// <summary>
    /// Authorizes either a verified Platform Administrator (JWT minted by the Backoffice SuperAdmin
    /// with a cryptographically signed 'impersonator' claim and Admin/SuperAdmin role),
    /// OR a CI worker providing a valid pre-shared CI Token via header 'X-CI-Token' or 'Authorization: Bearer [token]'.
    /// Rejects tenant-local Admin/SuperAdmin tokens with 403 Forbidden to prevent cross-tenant access.
    /// </summary>
    [AttributeUsage(AttributeTargets.Method | AttributeTargets.Class, AllowMultiple = false)]
    public class AuthorizeAdminOrCiTokenAttribute : Attribute, IAsyncActionFilter
    {
        public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
        {
            var user = context.HttpContext.User;
            var isAuthenticatedJwt = user.Identity?.IsAuthenticated == true;

            // 1. Check if user is an authenticated Platform Administrator (Backoffice SuperAdmin impersonation JWT)
            if (isAuthenticatedJwt)
            {
                var hasAdminRole = user.IsInRole("Admin") || user.IsInRole("SuperAdmin")
                    || user.HasClaim(ClaimTypes.Role, "Admin") || user.HasClaim(ClaimTypes.Role, "SuperAdmin");
                var hasPlatformImpersonator = !string.IsNullOrWhiteSpace(user.FindFirst("impersonator")?.Value);

                if (hasAdminRole && hasPlatformImpersonator)
                {
                    await next();
                    return;
                }
            }

            // 2. Check dedicated CI Token (header X-CI-Token or Authorization: Bearer <token>)
            var config = context.HttpContext.RequestServices.GetRequiredService<IConfiguration>();
            var configuredCiToken = config["MobileBuild:CiToken"];

            if (!string.IsNullOrWhiteSpace(configuredCiToken))
            {
                string? providedToken = null;

                if (context.HttpContext.Request.Headers.TryGetValue("X-CI-Token", out var headerVal))
                {
                    providedToken = headerVal.ToString();
                }
                else if (context.HttpContext.Request.Headers.TryGetValue("Authorization", out var authHeaderVal))
                {
                    var authStr = authHeaderVal.ToString();
                    if (authStr.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                    {
                        providedToken = authStr.Substring("Bearer ".Length).Trim();
                    }
                }

                if (!string.IsNullOrWhiteSpace(providedToken))
                {
                    var providedBytes = Encoding.UTF8.GetBytes(providedToken);
                    var configuredBytes = Encoding.UTF8.GetBytes(configuredCiToken);
                    if (providedBytes.Length == configuredBytes.Length &&
                        CryptographicOperations.FixedTimeEquals(providedBytes, configuredBytes))
                    {
                        // Create CI worker principal
                        var claims = new[]
                        {
                            new Claim(ClaimTypes.Name, "GitHubActions-CI"),
                            new Claim(ClaimTypes.Role, "MobileBuildWorker"),
                            new Claim("Scope", "mobile:build")
                        };
                        var identity = new ClaimsIdentity(claims, "CiTokenAuth");
                        context.HttpContext.User = new ClaimsPrincipal(identity);

                        await next();
                        return;
                    }
                }
            }

            // 3. Authenticated tenant-local user without Platform Admin privileges -> 403 Forbidden
            if (isAuthenticatedJwt)
            {
                context.Result = new ObjectResult(new { message = "Forbidden: Platform Administrator authorization required." })
                {
                    StatusCode = StatusCodes.Status403Forbidden
                };
                return;
            }

            context.Result = new UnauthorizedObjectResult(new { message = "Unauthorized: Valid Platform Administrator authorization or CI service token required." });
        }
    }
}
