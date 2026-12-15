using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.core.Interfaces;
using ms.admin.api.acya.infrastructure;

namespace ms.admin.api.acya.Controllers
{
    [ApiController]
    [Route("api/admin/tenant-assets")]
    public class TenantAssetsController : ControllerBase
    {
        private readonly ITenantAssetStorageService _assetStorage;
        private readonly IEnterpriseRepository _enterpriseRepository;
        private readonly MasterDbContext _context;
        private readonly ILogger<TenantAssetsController> _logger;

        public TenantAssetsController(
            ITenantAssetStorageService assetStorage,
            IEnterpriseRepository enterpriseRepository,
            MasterDbContext context,
            ILogger<TenantAssetsController> logger)
        {
            _assetStorage = assetStorage;
            _enterpriseRepository = enterpriseRepository;
            _context = context;
            _logger = logger;
        }

        [HttpPost("upload")]
        [Authorize(Roles = "SUPER_ADMIN")]
        [RequestSizeLimit(3 * 1024 * 1024)] // 3 MB envelope above 2 MB logo cap
        public async Task<IActionResult> UploadAsset(
            [FromForm] IFormFile? file,
            [FromForm] string? assetType,
            [FromForm] long? enterpriseId,
            [FromForm] string? stagingId,
            CancellationToken cancellationToken)
        {
            if (file == null || file.Length == 0)
            {
                return BadRequest("Aucun fichier n'a été fourni ou le fichier est vide.");
            }

            if (string.IsNullOrWhiteSpace(assetType))
            {
                return BadRequest("Le type de ressource ('logo' ou 'favicon') est requis.");
            }

            try
            {
                await using var stream = file.OpenReadStream();

                if (enterpriseId.HasValue)
                {
                    var enterprise = await _enterpriseRepository.GetByIdAsync(enterpriseId.Value);
                    if (enterprise == null)
                    {
                        return NotFound("Entreprise introuvable.");
                    }

                    var uploaded = await _assetStorage.SaveTenantAssetAsync(
                        stream,
                        file.Length,
                        file.ContentType,
                        file.FileName,
                        assetType,
                        enterprise.Slug,
                        cancellationToken: cancellationToken);

                    var actor = User?.Identity?.Name ?? "Super Admin";
                    await _context.MasterAuditLogs.AddAsync(new MasterAuditLog
                    {
                        TenantId = enterprise.Id,
                        Action = "Tenant Branding Asset Uploaded",
                        Details = $"Uploaded {uploaded.AssetType} ({uploaded.Width}x{uploaded.Height}px, {uploaded.SizeBytes} bytes) for tenant '{enterprise.Slug}'. File: {uploaded.FileName}",
                        PerformedBy = actor,
                        Timestamp = DateTime.UtcNow
                    }, cancellationToken);
                    await _context.SaveChangesAsync(cancellationToken);

                    return Ok(uploaded);
                }
                else
                {
                    var staged = await _assetStorage.SaveStagedAssetAsync(
                        stream,
                        file.Length,
                        file.ContentType,
                        file.FileName,
                        assetType,
                        stagingId,
                        cancellationToken: cancellationToken);

                    return Ok(staged);
                }
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Unexpected error while uploading tenant branding asset.");
                return StatusCode(StatusCodes.Status500InternalServerError, "Erreur lors du téléversement de l'image.");
            }
        }

        [HttpGet("{tenantSlug}/{fileName}")]
        [AllowAnonymous]
        public IActionResult GetTenantAsset(string tenantSlug, string fileName)
        {
            var stored = _assetStorage.ResolveTenantAsset(tenantSlug, fileName);
            if (stored == null)
            {
                return NotFound();
            }

            Response.Headers["X-Content-Type-Options"] = "nosniff";
            Response.Headers["Cache-Control"] = "public, max-age=86400, stale-while-revalidate=3600";
            return PhysicalFile(stored.FullPath, stored.ContentType);
        }

        [HttpGet("staging/{stagingId}/{fileName}")]
        [Authorize(Roles = "SUPER_ADMIN")]
        public IActionResult GetStagedAsset(string stagingId, string fileName)
        {
            var stored = _assetStorage.ResolveStagedAsset(stagingId, fileName);
            if (stored == null)
            {
                return NotFound();
            }

            Response.Headers["X-Content-Type-Options"] = "nosniff";
            Response.Headers["Cache-Control"] = "private, no-store";
            return PhysicalFile(stored.FullPath, stored.ContentType);
        }

        [HttpDelete("staging/{stagingId}")]
        [Authorize(Roles = "SUPER_ADMIN")]
        public IActionResult DeleteStagedAssets(string stagingId)
        {
            _assetStorage.DeleteStagingDirectory(stagingId);
            return NoContent();
        }
    }
}
