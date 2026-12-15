using System.IO;
using System.Threading;
using System.Threading.Tasks;
using ms.admin.api.acya.core.DTOs;

namespace ms.admin.api.acya.core.Interfaces
{
    public interface ITenantAssetStorageService
    {
        Task<TenantAssetUploadResponse> SaveTenantAssetAsync(
            Stream fileStream,
            long fileLength,
            string? declaredContentType,
            string? originalFileName,
            string assetType,
            string tenantSlug,
            string? publicBaseUrlOverride = null,
            CancellationToken cancellationToken = default);

        Task<TenantAssetUploadResponse> SaveStagedAssetAsync(
            Stream fileStream,
            long fileLength,
            string? declaredContentType,
            string? originalFileName,
            string assetType,
            string? stagingId,
            string? publicBaseUrlOverride = null,
            CancellationToken cancellationToken = default);

        TenantAssetPromotionResult PromoteStagedAssetIfApplicable(
            string? assetUrl,
            string targetTenantSlug,
            string? publicBaseUrlOverride = null);

        StoredAssetFile? ResolveTenantAsset(string tenantSlug, string fileName);
        StoredAssetFile? ResolveStagedAsset(string stagingId, string fileName);

        void DeleteFileIfExists(string? fullPath);
        void DeleteStagingDirectory(string? stagingId);
        void DeleteTenantDirectory(string? tenantSlug);
        int CleanupStaleStagingDirectories(int maxAgeHours = 24);
    }
}
