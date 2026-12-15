using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Interfaces;
using ms.admin.api.acya.common.Enums;
using ms.admin.api.acya.infrastructure;
using ms.admin.api.acya.Services;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace ms.admin.api.acya.Controllers
{
    public class CreateTenantRequest
    {
        public long? ExistingId { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Slug { get; set; }
        public string? Email { get; set; }
        public string? Phone { get; set; }
        public TenantPlan Plan { get; set; } = TenantPlan.Trial;
        public string? Notes { get; set; }
        public string? LogoUrl { get; set; }
        public string? FaviconUrl { get; set; }
        public string? PrimaryColor { get; set; }
        public string? SecondaryColor { get; set; }
        public string? CustomDomain { get; set; }
        public string? Language { get; set; }
        public string? Currency { get; set; }
        public bool IsSalingWood { get; set; }
        public bool IsManagingConstructions { get; set; }
        public bool IsManagingProduction { get; set; }

        public string? Description { get; set; }
        public string? MobileOne { get; set; }
        public string? MobileTwo { get; set; }
        public string? MatriculeFiscal { get; set; }
        public string? Devise { get; set; }
        public string? SiegeAddress { get; set; }
        public string? CommercialRegister { get; set; }
        public string? Capital { get; set; }

        public string? NameResponsable { get; set; }
        public string? SurnameResponsable { get; set; }
        public string? PositionResponsable { get; set; }
        public string? AdminSurname { get; set; }

        public List<SiteProvisionItem>? Sites { get; set; }

        public string? AdminUsername { get; set; } = "admin";
        public string? AdminEmail { get; set; } = string.Empty;
        public string? AdminPassword { get; set; }
        public bool HasAdminPasswordOverride { get; set; }
        public decimal? PlanPrice { get; set; }
        public string? RneDocumentUrl { get; set; }
    }

    public class UpdateEnterpriseRequest
    {
        public string Name { get; set; } = string.Empty;
        public string? Slug { get; set; }
        public string? Email { get; set; }
        public string? Phone { get; set; }
        public TenantPlan Plan { get; set; } = TenantPlan.Trial;
        public string? Notes { get; set; }
        public string? LogoUrl { get; set; }
        public string? FaviconUrl { get; set; }
        public string? PrimaryColor { get; set; }
        public string? SecondaryColor { get; set; }
        public string? CustomDomain { get; set; }
        public string? Language { get; set; }
        public string? Currency { get; set; }
        public bool IsSalingWood { get; set; }
        public bool IsManagingConstructions { get; set; }
        public bool IsManagingProduction { get; set; }
        public decimal? PlanPrice { get; set; }
        public string? RneDocumentUrl { get; set; }
    }

    public class TenantAppUserDto
    {
        public int Id { get; set; }
        public string? Login { get; set; }
        public string? Email { get; set; }
        public bool IsActive { get; set; }
        public string? FullName { get; set; }
        public string? Role { get; set; }
        public string? PhoneNumber { get; set; }
        public DateTime? CreatedAt { get; set; }
    }

    public class ResetTenantUserPasswordRequest
    {
        public string NewPassword { get; set; } = string.Empty;
    }

    public class UploadRneDocumentRequest
    {
        public string? RneDocumentUrl { get; set; }
    }


    [ApiController]
    [Route("api/admin/[controller]")]
    [Authorize(Roles = "SUPER_ADMIN")]
    public class EnterpriseController : ControllerBase
    {
        private readonly IEnterpriseRepository _enterpriseRepository;
        private readonly ITenantProvisioningService _provisioningService;
        private readonly MasterDbContext _context;
        private readonly Microsoft.Extensions.Configuration.IConfiguration _configuration;
        private readonly ms.admin.api.acya.core.Interfaces.IEmailService _emailService;
        private readonly ILogger<EnterpriseController> _logger;
        private readonly ITenantAssetStorageService? _assetStorage;

        public EnterpriseController(
            IEnterpriseRepository enterpriseRepository, 
            ITenantProvisioningService provisioningService, 
            MasterDbContext context,
            Microsoft.Extensions.Configuration.IConfiguration configuration,
            ms.admin.api.acya.core.Interfaces.IEmailService emailService,
            ILogger<EnterpriseController> logger,
            ITenantAssetStorageService? assetStorage = null)
        {
            _enterpriseRepository = enterpriseRepository;
            _provisioningService = provisioningService;
            _context = context;
            _configuration = configuration;
            _emailService = emailService;
            _logger = logger;
            _assetStorage = assetStorage;
        }

        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var enterprises = await _enterpriseRepository.GetAllAsync();
            foreach (var ent in enterprises)
            {
                ent.Notes = SanitizeNotesJson(ent.Notes);
            }
            return Ok(enterprises);
        }

        [HttpGet("pending")]
        public async Task<IActionResult> GetPending()
        {
            var enterprises = await _context.Enterprises
                .Where(e => e.Status == TenantStatus.Pending)
                .ToListAsync();
            foreach (var ent in enterprises)
            {
                ent.Notes = SanitizeNotesJson(ent.Notes);
            }
            return Ok(enterprises);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(long id)
        {
            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null) return NotFound();
            enterprise.Notes = SanitizeNotesJson(enterprise.Notes);
            return Ok(enterprise);
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateTenantRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Name))
            {
                return BadRequest("Enterprise Name is required.");
            }

            // 1. Slugification
            string slug = string.IsNullOrWhiteSpace(request.Slug) 
                ? Slugify(request.Name) 
                : Slugify(request.Slug);

            // Reserve technical subdomains
            var reservedSlugs = new[] { "admin", "api", "www", "preprod", "mail", "app", "dev", "staging" };
            if (reservedSlugs.Contains(slug))
            {
                return BadRequest("The requested slug is reserved.");
            }

            // 2. Slug availability verification
            var attempts = 0;
            var uniqueSlug = slug;
            while (await _context.Enterprises.AnyAsync(e => e.Slug == uniqueSlug && (!request.ExistingId.HasValue || e.Id != request.ExistingId.Value)))
            {
                if (!string.IsNullOrWhiteSpace(request.Slug))
                {
                    return BadRequest($"The subdomain slug '{request.Slug}' is already taken.");
                }
                attempts++;
                uniqueSlug = $"{slug}-{attempts}";
            }
            slug = uniqueSlug;

            var schemaName = $"tenant_{slug.Replace("-", "_")}";
            var defaultConnectionString = _configuration.GetConnectionString("DefaultTenantConnection") 
                ?? _configuration.GetConnectionString("MasterConnection") 
                ?? throw new InvalidOperationException("Default connection string is missing.");

            if (request.HasAdminPasswordOverride)
            {
                if (string.IsNullOrWhiteSpace(request.AdminPassword))
                {
                    return BadRequest("A replacement administrator password is required when password override is enabled.");
                }
                if (request.AdminPassword.Trim().Length < 8)
                {
                    return BadRequest("The administrator password must be at least 8 characters long.");
                }
            }
            else if (!string.IsNullOrWhiteSpace(request.AdminPassword) && request.AdminPassword.Trim().Length < 8)
            {
                return BadRequest("The administrator password must be at least 8 characters long.");
            }

            MasterEnterprise created;
            byte[]? precomputedHash = null;
            byte[]? precomputedSalt = null;
            string legacyPlaintextPassword = string.Empty;

            // Promote any staged branding assets into the resolved tenant directory before persistence/provisioning.
            var promotedAssetPaths = new List<string>();
            var promotedStagingIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            string? resolvedLogoUrl = request.LogoUrl;
            string? resolvedFaviconUrl = request.FaviconUrl;

            if (_assetStorage != null)
            {
                try
                {
                    if (!string.IsNullOrWhiteSpace(resolvedLogoUrl))
                    {
                        var logoPromo = _assetStorage.PromoteStagedAssetIfApplicable(resolvedLogoUrl, slug);
                        resolvedLogoUrl = logoPromo.FinalUrl;
                        if (logoPromo.WasPromoted)
                        {
                            if (!string.IsNullOrWhiteSpace(logoPromo.PromotedFilePath))
                                promotedAssetPaths.Add(logoPromo.PromotedFilePath);
                            if (!string.IsNullOrWhiteSpace(logoPromo.StagingId))
                                promotedStagingIds.Add(logoPromo.StagingId);
                        }
                    }

                    if (!string.IsNullOrWhiteSpace(resolvedFaviconUrl))
                    {
                        var faviconPromo = _assetStorage.PromoteStagedAssetIfApplicable(resolvedFaviconUrl, slug);
                        resolvedFaviconUrl = faviconPromo.FinalUrl;
                        if (faviconPromo.WasPromoted)
                        {
                            if (!string.IsNullOrWhiteSpace(faviconPromo.PromotedFilePath))
                                promotedAssetPaths.Add(faviconPromo.PromotedFilePath);
                            if (!string.IsNullOrWhiteSpace(faviconPromo.StagingId))
                                promotedStagingIds.Add(faviconPromo.StagingId);
                        }
                    }
                }
                catch (InvalidOperationException ex)
                {
                    foreach (var p in promotedAssetPaths)
                        _assetStorage.DeleteFileIfExists(p);
                    return BadRequest(ex.Message);
                }
            }

            if (request.ExistingId.HasValue)
            {
                var existing = await _enterpriseRepository.GetByIdAsync(request.ExistingId.Value);
                if (existing == null)
                {
                    return NotFound("Existing pending enterprise request not found.");
                }

                // Safely extract credentials preserved in existing notes before updating
                if (!string.IsNullOrWhiteSpace(existing.Notes))
                {
                    try
                    {
                        using var doc = System.Text.Json.JsonDocument.Parse(existing.Notes);
                        if (doc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object &&
                            doc.RootElement.TryGetProperty("user", out var userElem) &&
                            userElem.ValueKind == System.Text.Json.JsonValueKind.Object)
                        {
                            if (userElem.TryGetProperty("passwordHash", out var hElem) &&
                                userElem.TryGetProperty("passwordSalt", out var sElem) &&
                                hElem.ValueKind == System.Text.Json.JsonValueKind.String &&
                                sElem.ValueKind == System.Text.Json.JsonValueKind.String &&
                                !string.IsNullOrWhiteSpace(hElem.GetString()) &&
                                !string.IsNullOrWhiteSpace(sElem.GetString()))
                            {
                                var decodedHash = Convert.FromBase64String(hElem.GetString()!);
                                var decodedSalt = Convert.FromBase64String(sElem.GetString()!);
                                if (decodedHash.Length > 0 && decodedSalt.Length > 0)
                                {
                                    precomputedHash = decodedHash;
                                    precomputedSalt = decodedSalt;
                                }
                            }
                            else if (userElem.TryGetProperty("password", out var pElem) &&
                                     pElem.ValueKind == System.Text.Json.JsonValueKind.String &&
                                     !string.IsNullOrWhiteSpace(pElem.GetString()))
                            {
                                legacyPlaintextPassword = pElem.GetString()!.Trim();
                            }
                        }
                    }
                    catch
                    {
                        // Freeform or non-JSON notes
                    }
                }

                bool hasExplicitPassword = request.HasAdminPasswordOverride || !string.IsNullOrWhiteSpace(request.AdminPassword);
                bool hasStoredPrecomputedHash = precomputedHash != null && precomputedSalt != null;
                bool hasLegacyPlaintext = !string.IsNullOrWhiteSpace(legacyPlaintextPassword);

                if (!hasExplicitPassword && !hasStoredPrecomputedHash && !hasLegacyPlaintext)
                {
                    return BadRequest("No valid administrator credentials found for this pending registration. Please specify a replacement administrator password.");
                }

                existing.Name = request.Name;
                existing.Slug = slug;
                existing.Email = request.Email;
                existing.Phone = request.Phone;
                existing.SchemaName = schemaName;
                existing.Plan = request.Plan;
                // Preserve existing.Notes with credentials intact until provisioning succeeds (do not overwrite with request.Notes here)
                existing.LogoUrl = resolvedLogoUrl;
                existing.FaviconUrl = resolvedFaviconUrl;
                existing.PrimaryColor = request.PrimaryColor;
                existing.SecondaryColor = request.SecondaryColor;
                existing.CustomDomain = request.CustomDomain;
                existing.Language = request.Language ?? "fr";
                existing.Currency = request.Currency ?? "TND";
                existing.IsSalingWood = request.IsSalingWood;
                existing.IsManagingConstructions = request.IsManagingConstructions;
                existing.IsManagingProduction = request.IsManagingProduction;
                existing.PlanPrice = request.PlanPrice ?? (request.Plan switch
                {
                    TenantPlan.Starter => 90.00m,
                    TenantPlan.Pro => 99.00m,
                    TenantPlan.Enterprise => 299.00m,
                    _ => 0.00m
                });
                existing.Status = TenantStatus.Pending;

                await _enterpriseRepository.UpdateAsync(existing);
                created = existing;
            }
            else
            {
                decimal planPrice = request.PlanPrice ?? (request.Plan switch
                {
                    TenantPlan.Starter => 90.00m,
                    TenantPlan.Pro => 99.00m,
                    TenantPlan.Enterprise => 299.00m,
                    _ => 0.00m
                });

                // 3. Create Tenant in Central registry in Pending state
                var enterprise = new MasterEnterprise
                {
                    Name = request.Name,
                    Slug = slug,
                    Email = request.Email,
                    Phone = request.Phone,
                    SchemaName = schemaName,
                    ConnectionString = defaultConnectionString,
                    IsActive = false,
                    Plan = request.Plan,
                    Status = TenantStatus.Pending,
                    CreatedAt = DateTime.UtcNow,
                    Notes = request.Notes,
                    LogoUrl = resolvedLogoUrl,
                    FaviconUrl = resolvedFaviconUrl,
                    PrimaryColor = request.PrimaryColor,
                    SecondaryColor = request.SecondaryColor,
                    CustomDomain = request.CustomDomain,
                    Language = request.Language ?? "fr",
                    Currency = request.Currency ?? "TND",
                    IsSalingWood = request.IsSalingWood,
                    IsManagingConstructions = request.IsManagingConstructions,
                    IsManagingProduction = request.IsManagingProduction,
                    PlanPrice = planPrice
                };

                created = await _enterpriseRepository.AddAsync(enterprise);
            }

            // 4. Automatic non-interactive database provisioning
            var adminUsername = string.IsNullOrWhiteSpace(request.AdminUsername) ? "admin" : request.AdminUsername;
            var adminEmail = string.IsNullOrWhiteSpace(request.AdminEmail) ? (request.Email ?? $"admin@{slug}.acya.site") : request.AdminEmail;

            string? adminPassword = null;
            byte[]? finalHash = null;
            byte[]? finalSalt = null;

            if (request.ExistingId.HasValue)
            {
                if (request.HasAdminPasswordOverride || !string.IsNullOrWhiteSpace(request.AdminPassword))
                {
                    adminPassword = request.AdminPassword!.Trim();
                }
                else if (precomputedHash != null && precomputedSalt != null)
                {
                    finalHash = precomputedHash;
                    finalSalt = precomputedSalt;
                }
                else
                {
                    adminPassword = legacyPlaintextPassword;
                }
            }
            else
            {
                adminPassword = !string.IsNullOrWhiteSpace(request.AdminPassword)
                    ? request.AdminPassword.Trim()
                    : GenerateRandomPassword();
            }

            var provisionDetails = new TenantProvisionDetails
            {
                AdminUsername = adminUsername,
                AdminEmail = adminEmail,
                AdminPassword = adminPassword,
                PrecomputedPasswordHash = finalHash,
                PrecomputedPasswordSalt = finalSalt,
                AdminSurname = request.AdminSurname,
                Description = request.Description,
                MobileOne = request.MobileOne,
                MobileTwo = request.MobileTwo,
                MatriculeFiscal = request.MatriculeFiscal,
                Devise = request.Devise,
                SiegeAddress = request.SiegeAddress,
                CommercialRegister = request.CommercialRegister,
                Capital = request.Capital,
                NameResponsable = request.NameResponsable,
                SurnameResponsable = request.SurnameResponsable,
                PositionResponsable = request.PositionResponsable,
                Sites = request.Sites ?? new List<SiteProvisionItem>()
            };

            var provisionSuccess = await _provisioningService.ProvisionTenantAsync(
                created,
                provisionDetails
            );

            if (!provisionSuccess)
            {
                // Roll back any newly promoted branding assets so failed provisioning leaves no orphan files
                if (_assetStorage != null)
                {
                    foreach (var p in promotedAssetPaths)
                        _assetStorage.DeleteFileIfExists(p);
                    foreach (var sid in promotedStagingIds)
                        _assetStorage.DeleteStagingDirectory(sid);
                }

                if (request.ExistingId.HasValue)
                {
                    created.IsActive = false;
                    created.Status = TenantStatus.Pending;
                    await _enterpriseRepository.UpdateAsync(created);
                    return StatusCode(500, "Database provisioning failed. Registry reset to Pending.");
                }
                else
                {
                    // Rollback central registry entry
                    await _enterpriseRepository.DeleteAsync(created);
                    return StatusCode(500, "Database provisioning failed. Registry rollback initiated.");
                }
            }

            // Provisioning succeeded — remove consumed staging folders
            if (_assetStorage != null)
            {
                foreach (var sid in promotedStagingIds)
                    _assetStorage.DeleteStagingDirectory(sid);
            }

            // 5. Activate Registry details and scrub all credentials from master notes
            created.IsActive = true;
            created.Status = request.Plan == TenantPlan.Trial ? TenantStatus.Trial : TenantStatus.Active;
            created.ActivatedAt = DateTime.UtcNow;
            var notesToPersist = !string.IsNullOrWhiteSpace(request.Notes) ? request.Notes : created.Notes;
            created.Notes = SanitizeNotesJson(notesToPersist, removeAllCredentials: true);
            await _enterpriseRepository.UpdateAsync(created);

            // 6. Create Initial Subscription Record
            var subscription = new TenantSubscription
            {
                TenantId = created.Id,
                Plan = created.Plan,
                Status = created.Plan == TenantPlan.Trial ? SubscriptionStatuses.Trial : SubscriptionStatuses.Active,
                StartDate = DateTime.UtcNow,
                EndDate = DateTime.UtcNow.AddDays(created.Plan == TenantPlan.Trial ? 30 : 365),
                Price = created.PlanPrice,
                CreatedAt = DateTime.UtcNow
            };
            await _context.TenantSubscriptions.AddAsync(subscription);

            // 7. Generate Initial Invoice if paid plan (Standardized in TND)
            if (created.Plan != TenantPlan.Trial)
            {
                var invoice = new TenantInvoice
                {
                    TenantId = created.Id,
                    InvoiceNumber = $"INV-{DateTime.UtcNow:yyyyMMdd}-{created.Id}",
                    Amount = created.PlanPrice,
                    Currency = "TND",
                    Status = InvoiceStatuses.Unpaid,
                    BillingDate = DateTime.UtcNow,
                    DueDate = DateTime.UtcNow.AddDays(7),
                    CreatedAt = DateTime.UtcNow
                };
                await _context.TenantInvoices.AddAsync(invoice);
            }

            // 8. Log Master Audit Event
            var auditLog = new MasterAuditLog
            {
                TenantId = created.Id,
                Action = "Tenant Provisioned",
                Details = $"Tenant '{created.Name}' provisioned automatically. Plan: {request.Plan}. Subdomain: https://{slug}.acya.site",
                PerformedBy = "System / Onboarding",
                Timestamp = DateTime.UtcNow
            };
            await _context.MasterAuditLogs.AddAsync(auditLog);
            await _context.SaveChangesAsync();

            // 9. Send welcome email via n8n Email Service (Fail-safe)
            await _emailService.SendWelcomeEmailAsync(created, adminEmail, request.ExistingId, HttpContext?.TraceIdentifier);

            return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> Update(long id, [FromBody] UpdateEnterpriseRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Name))
            {
                return BadRequest("Enterprise Name is required.");
            }

            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null) return NotFound();

            if (!string.IsNullOrWhiteSpace(request.Slug))
            {
                string newSlug = Slugify(request.Slug);
                var reservedSlugs = new[] { "admin", "api", "www", "preprod", "mail", "app", "dev", "staging" };
                if (reservedSlugs.Contains(newSlug))
                {
                    return BadRequest("The requested slug is reserved.");
                }

                if (await _context.Enterprises.AnyAsync(e => e.Slug == newSlug && e.Id != id))
                {
                    return BadRequest($"The subdomain slug '{request.Slug}' is already taken.");
                }
                enterprise.Slug = newSlug;
            }

            // Production Feature Activation Safety Gate:
            // When transitioning IsManagingProduction from false to true for an existing tenant,
            // validate the schema, ensure schema objects exist, and verify before enabling.
            bool wasManagingProduction = enterprise.IsManagingProduction;
            bool isEnablingProduction = !wasManagingProduction && request.IsManagingProduction;

            if (isEnablingProduction)
            {
                if (string.IsNullOrWhiteSpace(enterprise.SchemaName) || !SchemaSanitizer.IsValidIdentifier(enterprise.SchemaName))
                {
                    _logger.LogError("Production feature activation rejected: tenant ID {EnterpriseId} has invalid or missing schema name '{SchemaName}'",
                        enterprise.Id, enterprise.SchemaName);
                    return BadRequest($"Cannot activate Production: tenant schema name '{enterprise.SchemaName}' is invalid.");
                }

                var activationResult = await _provisioningService.EnsureProductionLaborSchemaAsync(enterprise.SchemaName);
                if (!activationResult.Success)
                {
                    _logger.LogError("Production feature activation failed for tenant {Slug} ({SchemaName}): {Error}",
                        enterprise.Slug, enterprise.SchemaName, activationResult.ErrorMessage);
                    return StatusCode(StatusCodes.Status500InternalServerError, new
                    {
                        message = "Production feature activation failed: required database schema could not be verified or provisioned.",
                        error = activationResult.ErrorMessage
                    });
                }

                _logger.LogInformation("Production feature schema verified for tenant {Slug} ({SchemaName}). Already migrated: {AlreadyMigrated}",
                    enterprise.Slug, enterprise.SchemaName, activationResult.AlreadyMigrated);
            }

            enterprise.Name = request.Name;
            enterprise.Email = request.Email;
            enterprise.Phone = request.Phone;
            enterprise.Plan = request.Plan;
            enterprise.Notes = SanitizeNotesJson(request.Notes, removeAllCredentials: true);
            enterprise.LogoUrl = request.LogoUrl;
            enterprise.FaviconUrl = request.FaviconUrl;
            enterprise.PrimaryColor = request.PrimaryColor;
            enterprise.SecondaryColor = request.SecondaryColor;
            enterprise.CustomDomain = request.CustomDomain;
            enterprise.Language = request.Language ?? "fr";
            enterprise.Currency = request.Currency ?? "TND";
            enterprise.IsSalingWood = request.IsSalingWood;
            enterprise.IsManagingConstructions = request.IsManagingConstructions;
            enterprise.IsManagingProduction = request.IsManagingProduction;
            enterprise.PlanPrice = request.PlanPrice ?? (request.Plan switch
            {
                TenantPlan.Starter => 90.00m,
                TenantPlan.Pro => 99.00m,
                TenantPlan.Enterprise => 299.00m,
                _ => 0.00m
            });

            if (request.RneDocumentUrl != null)
            {
                enterprise.RneDocumentUrl = request.RneDocumentUrl;
            }

            await _enterpriseRepository.UpdateAsync(enterprise);

            // Synchronize tenant's schema tbl_enterprise if tenant database/schema is provisioned
            if (!string.IsNullOrWhiteSpace(enterprise.SchemaName) && SchemaSanitizer.IsValidIdentifier(enterprise.SchemaName))
            {
                try
                {
                    var safeSchema = SchemaSanitizer.QuoteIdentifier(enterprise.SchemaName);
                    var connStr = _configuration.GetConnectionString("MasterConnection");
                    using (var conn = new Npgsql.NpgsqlConnection(connStr))
                    {
                        await conn.OpenAsync();
                        var updateTenantSql = $@"
                            UPDATE {safeSchema}.tbl_enterprise
                            SET name = @name,
                                email = @email,
                                phone = @phone,
                                logourl = @logourl,
                                faviconurl = @faviconurl,
                                primarycolor = @primarycolor,
                                secondarycolor = @secondarycolor,
                                customdomain = @customdomain,
                                language = @language,
                                currency = @currency,
                                issalingwood = @issalingwood,
                                ismanagingconstructions = @ismanagingconstructions,
                                ismanagingproduction = @ismanagingproduction
                            WHERE id = 1 OR enterpriseguid IS NOT NULL;";

                        using (var cmd = new Npgsql.NpgsqlCommand(updateTenantSql, conn))
                        {
                            cmd.Parameters.AddWithValue("name", enterprise.Name);
                            cmd.Parameters.AddWithValue("email", (object?)enterprise.Email ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("phone", (object?)enterprise.Phone ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("logourl", (object?)enterprise.LogoUrl ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("faviconurl", (object?)enterprise.FaviconUrl ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("primarycolor", (object?)enterprise.PrimaryColor ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("secondarycolor", (object?)enterprise.SecondaryColor ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("customdomain", (object?)enterprise.CustomDomain ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("language", (object?)enterprise.Language ?? "fr");
                            cmd.Parameters.AddWithValue("currency", (object?)enterprise.Currency ?? "TND");
                            cmd.Parameters.AddWithValue("issalingwood", enterprise.IsSalingWood);
                            cmd.Parameters.AddWithValue("ismanagingconstructions", enterprise.IsManagingConstructions);
                            cmd.Parameters.AddWithValue("ismanagingproduction", enterprise.IsManagingProduction);

                            await cmd.ExecuteNonQueryAsync();
                        }
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Failed to synchronize tbl_enterprise for schema '{SchemaName}'", enterprise.SchemaName);
                }
            }

            var auditLog = new MasterAuditLog
            {
                TenantId = enterprise.Id,
                Action = "Tenant Settings Updated",
                Details = $"Tenant '{enterprise.Name}' settings updated by Super Admin.",
                PerformedBy = "Super Admin",
                Timestamp = DateTime.UtcNow
            };
            await _context.MasterAuditLogs.AddAsync(auditLog);
            await _context.SaveChangesAsync();

            return Ok(enterprise);
        }

        [HttpPut("{id}/activate")]
        public async Task<IActionResult> Activate(long id)
        {
            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null) return NotFound();

            enterprise.IsActive = true;
            enterprise.Status = enterprise.Plan == TenantPlan.Trial ? TenantStatus.Trial : TenantStatus.Active;
            enterprise.ActivatedAt = System.DateTime.UtcNow;

            await _enterpriseRepository.UpdateAsync(enterprise);

            var auditLog = new MasterAuditLog
            {
                TenantId = enterprise.Id,
                Action = "Tenant Activated",
                Details = $"Tenant '{enterprise.Name}' activated by Super Admin.",
                PerformedBy = "Super Admin",
                Timestamp = DateTime.UtcNow
            };
            await _context.MasterAuditLogs.AddAsync(auditLog);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpPut("{id}/suspend")]
        public async Task<IActionResult> Suspend(long id)
        {
            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null) return NotFound();

            enterprise.IsActive = false;
            enterprise.Status = TenantStatus.Suspended;

            await _enterpriseRepository.UpdateAsync(enterprise);

            var auditLog = new MasterAuditLog
            {
                TenantId = enterprise.Id,
                Action = "Tenant Suspended",
                Details = $"Tenant '{enterprise.Name}' suspended by Super Admin.",
                PerformedBy = "Super Admin",
                Timestamp = DateTime.UtcNow
            };
            await _context.MasterAuditLogs.AddAsync(auditLog);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpGet("{id}/impersonate")]
        public async Task<IActionResult> Impersonate(long id)
        {
            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null) return NotFound();

            // Load the tenant's admin user credentials directly from the tenant schema
            string adminLogin = "";
            string adminEmail = "";
            string adminFullName = "";
            string permissionsJson = "";

            try
            {
                var safeSchema = SchemaSanitizer.QuoteIdentifier(enterprise.SchemaName);
                var connStr = _configuration.GetConnectionString("MasterConnection");
                using (var conn = new Npgsql.NpgsqlConnection(connStr))
                {
                    await conn.OpenAsync();
                    var sql = $@"
                        SELECT u.login, u.email, p.fullname, COALESCE(r.""Permissions""::text, '')
                        FROM {safeSchema}.tbl_app_user u
                        JOIN {safeSchema}.tbl_person p ON u.idperson = p.id
                        LEFT JOIN {safeSchema}.tbl_user_permissions r ON u.id = r.""UserId""
                        LIMIT 1;";
                    
                    using (var cmd = new Npgsql.NpgsqlCommand(sql, conn))
                    {
                        using (var reader = await cmd.ExecuteReaderAsync())
                        {
                            if (await reader.ReadAsync())
                            {
                                adminLogin = reader.GetString(0);
                                adminEmail = reader.GetString(1);
                                adminFullName = reader.GetString(2);
                                permissionsJson = reader.GetString(3);
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, "Failed to query tenant admin user details.");
            }

            if (string.IsNullOrEmpty(adminLogin))
            {
                return NotFound("No admin user found for this tenant.");
            }

            // Generate Client JWT Token using configured tenant client key
            var clientJwtSecret = _configuration["ClientJwtSettings:Secret"] 
                ?? _configuration["JWTSettings:securityKey"]
                ?? throw new InvalidOperationException("Tenant client JWT secret is not configured.");
            var key = System.Text.Encoding.ASCII.GetBytes(clientJwtSecret);
            var callerUsername = User.Identity?.Name
                ?? User.FindFirst(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.UniqueName)?.Value
                ?? User.FindFirst(System.Security.Claims.ClaimTypes.Name)?.Value
                ?? "SuperAdmin";

            var effectiveName = !string.IsNullOrWhiteSpace(adminFullName) ? adminFullName : callerUsername;

            var claims = new System.Collections.Generic.List<System.Security.Claims.Claim>
            {
                new System.Security.Claims.Claim(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Email, adminEmail),
                new System.Security.Claims.Claim(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Name, adminFullName),
                new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Name, effectiveName),
                new System.Security.Claims.Claim(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.UniqueName, effectiveName),
                new System.Security.Claims.Claim(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.NameId, "1"), // Placeholder ID
                new System.Security.Claims.Claim(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Aud, "https://acya.site"),
                new System.Security.Claims.Claim(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Iss, "https://acya.site/api/"),
                new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Role, "Admin"),
                new System.Security.Claims.Claim("EnterpriseId", "1"),
                new System.Security.Claims.Claim("tenant_slug", enterprise.Slug),
                new System.Security.Claims.Claim("impersonator", callerUsername),
                new System.Security.Claims.Claim("impersonator_username", callerUsername)
            };

            if (!string.IsNullOrEmpty(permissionsJson))
            {
                claims.Add(new System.Security.Claims.Claim("Permissions", permissionsJson));
            }

            var tokenHandler = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler();
            var tokenDescriptor = new Microsoft.IdentityModel.Tokens.SecurityTokenDescriptor
            {
                Subject = new System.Security.Claims.ClaimsIdentity(claims),
                Expires = DateTime.UtcNow.AddHours(2),
                SigningCredentials = new Microsoft.IdentityModel.Tokens.SigningCredentials(
                    new Microsoft.IdentityModel.Tokens.SymmetricSecurityKey(key),
                    Microsoft.IdentityModel.Tokens.SecurityAlgorithms.HmacSha256
                )
            };

            var token = tokenHandler.CreateToken(tokenDescriptor);
            var impersonationToken = tokenHandler.WriteToken(token);

            // Log Master Audit Log Impersonation trigger
            var auditLog = new MasterAuditLog
            {
                TenantId = enterprise.Id,
                Action = "Impersonation Triggered",
                Details = $"Super Admin impersonated tenant '{enterprise.Name}' admin user.",
                PerformedBy = "Super Admin",
                Timestamp = DateTime.UtcNow
            };
            await _context.MasterAuditLogs.AddAsync(auditLog);
            await _context.SaveChangesAsync();

            return Ok(new { Token = impersonationToken });
        }

        [HttpGet("{id}/users")]
        public async Task<IActionResult> GetUsers(long id, [FromQuery] int page = 1, [FromQuery] int pageSize = 10)
        {
            if (page < 1) page = 1;
            if (pageSize < 1 || pageSize > 100) pageSize = 10;

            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null) return NotFound("Enterprise not found.");

            if (!enterprise.IsActive)
            {
                return BadRequest("Cannot fetch users for an inactive tenant.");
            }

            var users = new System.Collections.Generic.List<TenantAppUserDto>();
            int totalCount = 0;

            try
            {
                var safeSchema = SchemaSanitizer.QuoteIdentifier(enterprise.SchemaName);
                var connStr = _configuration.GetConnectionString("MasterConnection");
                using (var conn = new Npgsql.NpgsqlConnection(connStr))
                {
                    await conn.OpenAsync();

                    // 1. Get total count
                    var countSql = $"SELECT COUNT(*) FROM {safeSchema}.tbl_app_user";
                    using (var countCmd = new Npgsql.NpgsqlCommand(countSql, conn))
                    {
                        totalCount = Convert.ToInt32(await countCmd.ExecuteScalarAsync());
                    }

                    // 2. Get paginated list of users
                    var sql = $@"
                        SELECT u.id, u.login, u.email, u.isactive, p.fullname, p.idrole, p.phonenumber, p.creationdate
                        FROM {safeSchema}.tbl_app_user u
                        JOIN {safeSchema}.tbl_person p ON u.idperson = p.id
                        ORDER BY p.creationdate DESC
                        LIMIT @Limit OFFSET @Offset;";

                    using (var cmd = new Npgsql.NpgsqlCommand(sql, conn))
                    {
                        cmd.Parameters.AddWithValue("@Limit", pageSize);
                        cmd.Parameters.AddWithValue("@Offset", (page - 1) * pageSize);

                        using (var reader = await cmd.ExecuteReaderAsync())
                        {
                            while (await reader.ReadAsync())
                            {
                                int roleValue = reader.IsDBNull(5) ? 30 : reader.GetInt32(5);
                                string roleName = roleValue switch
                                {
                                    10 => "SuperAdmin",
                                    20 => "Admin",
                                    30 => "User",
                                    40 => "Conductor",
                                    45 => "Driver",
                                    50 => "Seller",
                                    60 => "InvoiceAgent",
                                    70 => "StoreManager",
                                    _ => $"Role {roleValue}"
                                };

                                users.Add(new TenantAppUserDto
                                {
                                    Id = reader.GetInt32(0),
                                    Login = reader.IsDBNull(1) ? null : reader.GetString(1),
                                    Email = reader.IsDBNull(2) ? null : reader.GetString(2),
                                    IsActive = reader.GetBoolean(3),
                                    FullName = reader.IsDBNull(4) ? null : reader.GetString(4),
                                    Role = roleName,
                                    PhoneNumber = reader.IsDBNull(6) ? null : reader.GetString(6),
                                    CreatedAt = reader.IsDBNull(7) ? null : (DateTime?)reader.GetDateTime(7)
                                });
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, "Failed to query tenant users.");
            }

            return Ok(new { TotalCount = totalCount, Users = users });
        }

        [HttpPut("{id}/users/{userId}/reset-password")]
        public async Task<IActionResult> ResetUserPassword(long id, int userId, [FromBody] ResetTenantUserPasswordRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.NewPassword))
            {
                return BadRequest("New password is required.");
            }

            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null) return NotFound("Enterprise not found.");

            if (!enterprise.IsActive)
            {
                return BadRequest("Cannot reset passwords for inactive tenants.");
            }

            string userLogin = string.Empty;
            string userEmail = string.Empty;

            try
            {
                var safeSchema = SchemaSanitizer.QuoteIdentifier(enterprise.SchemaName);
                var connStr = _configuration.GetConnectionString("MasterConnection");
                using (var conn = new Npgsql.NpgsqlConnection(connStr))
                {
                    await conn.OpenAsync();

                    // Verify user existence and get user info
                    var verifySql = $"SELECT login, email FROM {safeSchema}.tbl_app_user WHERE id = @UserId";
                    using (var verifyCmd = new Npgsql.NpgsqlCommand(verifySql, conn))
                    {
                        verifyCmd.Parameters.AddWithValue("@UserId", userId);
                        using (var reader = await verifyCmd.ExecuteReaderAsync())
                        {
                            if (await reader.ReadAsync())
                            {
                                userLogin = reader.IsDBNull(0) ? "" : reader.GetString(0);
                                userEmail = reader.IsDBNull(1) ? "" : reader.GetString(1);
                            }
                            else
                            {
                                return NotFound($"User with ID {userId} not found in this tenant.");
                            }
                        }
                    }

                    // Compute hash and salt using HMACSHA512
                    using var hmac = new System.Security.Cryptography.HMACSHA512();
                    var passwordHash = hmac.ComputeHash(System.Text.Encoding.UTF8.GetBytes(request.NewPassword));
                    var passwordSalt = hmac.Key;

                    // Update user password
                    var updateSql = $@"
                        UPDATE {safeSchema}.tbl_app_user
                        SET passwordhash = @PasswordHash, passwordsalt = @PasswordSalt
                        WHERE id = @UserId;";

                    using (var updateCmd = new Npgsql.NpgsqlCommand(updateSql, conn))
                    {
                        updateCmd.Parameters.AddWithValue("@UserId", userId);
                        updateCmd.Parameters.AddWithValue("@PasswordHash", passwordHash);
                        updateCmd.Parameters.AddWithValue("@PasswordSalt", passwordSalt);

                        await updateCmd.ExecuteNonQueryAsync();
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, "Failed to reset user password.");
            }

            // Log Master Audit Log event
            var auditLog = new MasterAuditLog
            {
                TenantId = enterprise.Id,
                Action = "User Password Reset",
                Details = $"Super Admin reset password for tenant user ID: {userId} (login: {userLogin}, email: {userEmail}).",
                PerformedBy = "Super Admin",
                Timestamp = DateTime.UtcNow
            };
            await _context.MasterAuditLogs.AddAsync(auditLog);
            await _context.SaveChangesAsync();

            return NoContent();
        }


        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(long id)
        {
            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null) return NotFound();

            var deprovisionSuccess = await _provisioningService.DeprovisionTenantAsync(enterprise);
            if (!deprovisionSuccess)
            {
                return StatusCode(500, "Deprovisioning database schema failed. Tenant registry entry was not removed.");
            }

            // Log deletion audit event before removing registry
            var auditLog = new MasterAuditLog
            {
                TenantId = null, // Set null as enterprise registry will be deleted
                Action = "Tenant Deleted",
                Details = $"Tenant '{enterprise.Name}' (Slug: {enterprise.Slug}, Schema: {enterprise.SchemaName}) deleted permanently.",
                PerformedBy = "Super Admin",
                Timestamp = DateTime.UtcNow
            };
            await _context.MasterAuditLogs.AddAsync(auditLog);
            await _context.SaveChangesAsync();

            await _enterpriseRepository.DeleteAsync(enterprise);
            _assetStorage?.DeleteTenantDirectory(enterprise.Slug);
            return NoContent();
        }

        [HttpPost("{id}/upload-rne")]
        [RequestSizeLimit(16 * 1024 * 1024)]
        public async Task<IActionResult> UploadRneDocument(long id, [FromForm] IFormFile? file)
        {
            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null)
            {
                return NotFound("Entreprise introuvable.");
            }

            if (file == null || file.Length == 0)
            {
                return BadRequest("Aucun fichier n'a été fourni ou le fichier est vide.");
            }

            if (file.Length > 15 * 1024 * 1024)
            {
                return BadRequest("La taille du fichier PDF ne doit pas dépasser 15 Mo.");
            }

            // Backend validation: Verify PDF magic bytes (%PDF)
            byte[] header = new byte[4];
            using (var stream = file.OpenReadStream())
            {
                int bytesRead = await stream.ReadAsync(header, 0, 4);
                if (bytesRead < 4 || header[0] != 0x25 || header[1] != 0x50 || header[2] != 0x44 || header[3] != 0x46)
                {
                    return BadRequest("Le fichier téléversé n'est pas un document PDF valide.");
                }

                stream.Position = 0;
                using var memoryStream = new MemoryStream();
                await stream.CopyToAsync(memoryStream);
                byte[] fileBytes = memoryStream.ToArray();

                string base64 = Convert.ToBase64String(fileBytes);
                string dataUrl = $"data:application/pdf;base64,{base64}";

                enterprise.RneDocumentUrl = dataUrl;

                // Synchronize notes JSON if rneDocumentUrl is also tracked in registration metadata
                if (!string.IsNullOrWhiteSpace(enterprise.Notes))
                {
                    try
                    {
                        var notesDict = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(enterprise.Notes);
                        if (notesDict != null)
                        {
                            notesDict["rneDocumentUrl"] = dataUrl;
                            enterprise.Notes = System.Text.Json.JsonSerializer.Serialize(notesDict);
                        }
                    }
                    catch
                    {
                        // Notes may contain freeform notes
                    }
                }

                await _enterpriseRepository.UpdateAsync(enterprise);

                var auditLog = new MasterAuditLog
                {
                    TenantId = enterprise.Id,
                    Action = "RNE Document Uploaded",
                    Details = $"Document PDF RNE téléversé avec succès pour '{enterprise.Name}' (ID: {enterprise.Id}). Fichier: {file.FileName} ({Math.Round(file.Length / (1024.0 * 1024.0), 2)} Mo).",
                    PerformedBy = User.Identity?.Name ?? "Super Admin",
                    Timestamp = DateTime.UtcNow
                };
                await _context.MasterAuditLogs.AddAsync(auditLog);
                await _context.SaveChangesAsync();

                return Ok(new
                {
                    message = "Le document RNE a été ajouté avec succès.",
                    enterpriseId = enterprise.Id,
                    rneDocumentUrl = enterprise.RneDocumentUrl
                });
            }
        }

        [HttpPost("{id}/rne-document")]
        [RequestSizeLimit(16 * 1024 * 1024)]
        public async Task<IActionResult> SetRneDocument(long id, [FromBody] UploadRneDocumentRequest request)
        {
            var enterprise = await _enterpriseRepository.GetByIdAsync(id);
            if (enterprise == null)
            {
                return NotFound("Entreprise introuvable.");
            }

            if (string.IsNullOrWhiteSpace(request.RneDocumentUrl))
            {
                return BadRequest("Le document RNE est requis.");
            }

            if (request.RneDocumentUrl.StartsWith("data:application/pdf;base64,", StringComparison.OrdinalIgnoreCase))
            {
                var base64Data = request.RneDocumentUrl.Substring("data:application/pdf;base64,".Length);
                try
                {
                    var bytes = Convert.FromBase64String(base64Data);
                    if (bytes.Length == 0)
                    {
                        return BadRequest("Le fichier sélectionné est vide.");
                    }
                    if (bytes.Length > 15 * 1024 * 1024)
                    {
                        return BadRequest("La taille du fichier PDF ne doit pas dépasser 15 Mo.");
                    }
                    if (bytes.Length < 4 || bytes[0] != 0x25 || bytes[1] != 0x50 || bytes[2] != 0x44 || bytes[3] != 0x46)
                    {
                        return BadRequest("Le fichier téléversé n'est pas un document PDF valide.");
                    }
                }
                catch
                {
                    return BadRequest("Format de données Base64 invalide.");
                }
            }

            enterprise.RneDocumentUrl = request.RneDocumentUrl;
            if (!string.IsNullOrWhiteSpace(enterprise.Notes))
            {
                try
                {
                    var notesDict = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(enterprise.Notes);
                    if (notesDict != null)
                    {
                        notesDict["rneDocumentUrl"] = request.RneDocumentUrl;
                        enterprise.Notes = System.Text.Json.JsonSerializer.Serialize(notesDict);
                    }
                }
                catch { }
            }

            await _enterpriseRepository.UpdateAsync(enterprise);

            var auditLog = new MasterAuditLog
            {
                TenantId = enterprise.Id,
                Action = "RNE Document Uploaded",
                Details = $"Document PDF RNE enregistré pour '{enterprise.Name}' (ID: {enterprise.Id}).",
                PerformedBy = User.Identity?.Name ?? "Super Admin",
                Timestamp = DateTime.UtcNow
            };
            await _context.MasterAuditLogs.AddAsync(auditLog);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Le document RNE a été ajouté avec succès.",
                enterpriseId = enterprise.Id,
                rneDocumentUrl = enterprise.RneDocumentUrl
            });
        }

        private string Slugify(string name)
        {
            if (string.IsNullOrWhiteSpace(name)) return "tenant";
            
            var s = name.ToLowerInvariant();
            var sb = new System.Text.StringBuilder();
            foreach (char c in s)
            {
                if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'))
                {
                    sb.Append(c);
                }
                else if (c == ' ' || c == '-' || c == '_')
                {
                    sb.Append('-');
                }
            }
            var slug = sb.ToString().Replace("--", "-").Trim('-');
            return string.IsNullOrEmpty(slug) ? "tenant" : slug;
        }

        private string GenerateRandomPassword()
        {
            return Guid.NewGuid().ToString("N").Substring(0, 10) + "A1!";
        }

        private static string? SanitizeNotesJson(string? rawNotes, bool removeAllCredentials = false)
        {
            if (string.IsNullOrWhiteSpace(rawNotes)) return rawNotes;
            try
            {
                var jsonNode = System.Text.Json.Nodes.JsonNode.Parse(rawNotes);
                if (jsonNode is System.Text.Json.Nodes.JsonObject obj && obj["user"] is System.Text.Json.Nodes.JsonObject userObj)
                {
                    bool hasPlaintext = userObj.ContainsKey("password") && !string.IsNullOrWhiteSpace(userObj["password"]?.ToString());
                    bool hasHashAndSalt = (userObj.ContainsKey("passwordHash") && !string.IsNullOrWhiteSpace(userObj["passwordHash"]?.ToString()))
                                       || (userObj.ContainsKey("passwordSalt") && !string.IsNullOrWhiteSpace(userObj["passwordSalt"]?.ToString()));
                    bool alreadyHadFlag = userObj.ContainsKey("hasPassword")
                                       && bool.TryParse(userObj["hasPassword"]?.ToString(), out var flagVal)
                                       && flagVal;

                    bool hadCredential = hasPlaintext || hasHashAndSalt || alreadyHadFlag;

                    // Always redact credential values
                    if (userObj.ContainsKey("password")) userObj.Remove("password");
                    if (userObj.ContainsKey("passwordHash")) userObj.Remove("passwordHash");
                    if (userObj.ContainsKey("passwordSalt")) userObj.Remove("passwordSalt");

                    if (removeAllCredentials)
                    {
                        if (userObj.ContainsKey("hasPassword")) userObj.Remove("hasPassword");
                    }
                    else if (hadCredential)
                    {
                        userObj["hasPassword"] = true;
                    }
                    else
                    {
                        if (userObj.ContainsKey("hasPassword")) userObj.Remove("hasPassword");
                    }
                }
                return jsonNode.ToJsonString();
            }
            catch
            {
                return rawNotes;
            }
        }

        private async Task WriteWelcomeEmailAsync(MasterEnterprise enterprise, string adminUsername, string adminEmail, string adminPassword)
        {
            try
            {
                var emailDir = "/app/welcome-emails";
                if (!System.IO.Directory.Exists(emailDir))
                {
                    System.IO.Directory.CreateDirectory(emailDir);
                }

                var emailContent = $@"<!DOCTYPE html>
<html>
<head>
    <meta charset='utf-8'>
    <title>Bienvenue chez ACYA ERP</title>
</head>
<body style='font-family: Arial, sans-serif; line-height: 1.6; color: #333333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;'>
    <div style='text-align: center; margin-bottom: 30px;'>
        <h1 style='color: #2563EB; margin: 0;'>ACYA Multi-Tenant Platform</h1>
        <p style='color: #666666; font-size: 14px;'>Votre portail SaaS est opérationnel</p>
    </div>
    
    <div style='background-color: #f3f4f6; padding: 20px; border-radius: 6px; margin-bottom: 25px;'>
        <h2 style='margin-top: 0; color: #1f2937;'>Bienvenue {enterprise.Name} !</h2>
        <p style='margin-bottom: 0;'>Votre espace de travail multi-tenant a été provisionné automatiquement. Vous pouvez y accéder immédiatement.</p>
    </div>

    <h3 style='color: #374151; border-bottom: 2px solid #f3f4f6; padding-bottom: 8px;'>Informations de connexion administratives</h3>
    <table style='width: 100%; border-collapse: collapse;'>
        <tr>
            <td style='padding: 8px 0; font-weight: bold; width: 150px;'>Adresse URL :</td>
            <td style='padding: 8px 0;'><a href='https://{enterprise.Slug}.acya.site' style='color: #2563EB; font-weight: bold;'>https://{enterprise.Slug}.acya.site</a></td>
        </tr>
        <tr>
            <td style='padding: 8px 0; font-weight: bold;'>Identifiant :</td>
            <td style='padding: 8px 0; font-family: monospace; font-size: 14px;'>{adminUsername}</td>
        </tr>
        <tr>
            <td style='padding: 8px 0; font-weight: bold;'>Mot de passe :</td>
            <td style='padding: 8px 0; font-family: monospace; font-size: 14px; color: #d97706;'>[Transmis de manière sécurisée lors du provisionnement]</td>
        </tr>
        <tr>
            <td style='padding: 8px 0; font-weight: bold;'>Adresse Email :</td>
            <td style='padding: 8px 0;'>{adminEmail}</td>
        </tr>
    </table>

    <div style='margin-top: 35px; border-top: 1px solid #e0e0e0; padding-top: 20px; font-size: 12px; color: #888888; text-align: center;'>
        <p>Cet email a été généré automatiquement par le SaaS Lifecycle System (SLS).</p>
        <p>&copy; 2026 ACYA Consulting. Tous droits réservés.</p>
    </div>
</body>
</html>";

                var emailPath = System.IO.Path.Combine(emailDir, $"{enterprise.Slug}.html");
                await System.IO.File.WriteAllTextAsync(emailPath, emailContent);
            }
            catch (Exception ex)
            {
                // Fail-safe welcome email log error
                Console.WriteLine($"[WelcomeEmailError] Failed to write welcome email file: {ex.Message}");
            }
        }
    }
}
