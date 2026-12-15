using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Interfaces;

namespace ms.admin.api.acya.infrastructure.Services
{
    public class TenantAssetStorageService : ITenantAssetStorageService
    {
        public const string DefaultStorageRoot = "/data/acya/tenant-assets";
        public const string DefaultPublicBaseUrl = "https://admin.acya.site/api/admin/tenant-assets";
        private const string StagingFolderName = "_staging";

        private static readonly Regex TenantSlugRegex = new(
            "^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$",
            RegexOptions.Compiled | RegexOptions.CultureInvariant);

        private static readonly Regex StagingIdRegex = new(
            "^[a-f0-9]{16,32}$",
            RegexOptions.Compiled | RegexOptions.CultureInvariant);

        private static readonly Regex AssetFileNameRegex = new(
            "^(logo|favicon)-[a-f0-9]{12}\\.(png|jpg|webp|ico)$",
            RegexOptions.Compiled | RegexOptions.CultureInvariant);

        private static readonly Regex StagedUrlExtractRegex = new(
            "/staging/([a-f0-9]{16,32})/((logo|favicon)-[a-f0-9]{12}\\.(png|jpg|webp|ico))$",
            RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        private static readonly HashSet<string> ReservedSlugs = new(StringComparer.OrdinalIgnoreCase)
        {
            "admin", "api", "www", "preprod", "mail", "app", "dev", "staging", "_staging", "assets", "public"
        };

        private readonly string _storageRoot;
        private readonly string _publicBaseUrl;
        private readonly ILogger<TenantAssetStorageService> _logger;

        public TenantAssetStorageService(
            IConfiguration configuration,
            ILogger<TenantAssetStorageService> logger)
        {
            _logger = logger;
            var configuredRoot = configuration["TenantAssets:StorageRoot"];
            _storageRoot = Path.GetFullPath(
                string.IsNullOrWhiteSpace(configuredRoot) ? DefaultStorageRoot : configuredRoot.Trim());

            var configuredPublicBase = configuration["TenantAssets:PublicBaseUrl"];
            _publicBaseUrl = (string.IsNullOrWhiteSpace(configuredPublicBase)
                ? DefaultPublicBaseUrl
                : configuredPublicBase.Trim()).TrimEnd('/');
        }

        public string StorageRoot => _storageRoot;

        public async Task<TenantAssetUploadResponse> SaveTenantAssetAsync(
            Stream fileStream,
            long fileLength,
            string? declaredContentType,
            string? originalFileName,
            string assetType,
            string tenantSlug,
            string? publicBaseUrlOverride = null,
            CancellationToken cancellationToken = default)
        {
            var normalizedSlug = ValidateAndNormalizeTenantSlug(tenantSlug);
            var normalizedType = NormalizeAssetType(assetType);

            var data = await ReadBoundedBytesAsync(fileStream, fileLength, normalizedType, cancellationToken);
            var validation = ImageContentValidator.Validate(data, normalizedType, declaredContentType, originalFileName);
            if (!validation.IsValid)
            {
                throw new InvalidOperationException(validation.ErrorMessage ?? "Image invalide.");
            }

            // TODO(security): Integrate external antivirus/malware scanning service before persisting uploaded assets.
            var tenantDir = ResolveContainedPath(_storageRoot, normalizedSlug);
            Directory.CreateDirectory(tenantDir);

            var fileName = GenerateServerFileName(normalizedType, validation.CanonicalExtension);
            var targetPath = ResolveContainedPath(tenantDir, fileName);

            await WriteAtomicallyAsync(targetPath, data, cancellationToken);
            RemovePreviousAssetsOfType(tenantDir, normalizedType, fileName);

            var baseUrl = ResolvePublicBaseUrl(publicBaseUrlOverride);
            var publicUrl = $"{baseUrl}/{normalizedSlug}/{fileName}";

            return new TenantAssetUploadResponse
            {
                Url = publicUrl,
                AssetType = normalizedType,
                FileName = fileName,
                ContentType = validation.ContentType,
                SizeBytes = data.LongLength,
                Width = validation.Width,
                Height = validation.Height,
                TenantSlug = normalizedSlug,
                IsStaged = false
            };
        }

        public async Task<TenantAssetUploadResponse> SaveStagedAssetAsync(
            Stream fileStream,
            long fileLength,
            string? declaredContentType,
            string? originalFileName,
            string assetType,
            string? stagingId,
            string? publicBaseUrlOverride = null,
            CancellationToken cancellationToken = default)
        {
            var normalizedType = NormalizeAssetType(assetType);
            var safeStagingId = string.IsNullOrWhiteSpace(stagingId)
                ? GenerateRandomHex(12) // 24 hex chars
                : ValidateStagingId(stagingId);

            var data = await ReadBoundedBytesAsync(fileStream, fileLength, normalizedType, cancellationToken);
            var validation = ImageContentValidator.Validate(data, normalizedType, declaredContentType, originalFileName);
            if (!validation.IsValid)
            {
                throw new InvalidOperationException(validation.ErrorMessage ?? "Image invalide.");
            }

            var stagingRoot = ResolveContainedPath(_storageRoot, StagingFolderName);
            var stagingDir = ResolveContainedPath(stagingRoot, safeStagingId);
            Directory.CreateDirectory(stagingDir);

            var fileName = GenerateServerFileName(normalizedType, validation.CanonicalExtension);
            var targetPath = ResolveContainedPath(stagingDir, fileName);

            await WriteAtomicallyAsync(targetPath, data, cancellationToken);
            RemovePreviousAssetsOfType(stagingDir, normalizedType, fileName);

            var baseUrl = ResolvePublicBaseUrl(publicBaseUrlOverride);
            var stagedUrl = $"{baseUrl}/staging/{safeStagingId}/{fileName}";

            return new TenantAssetUploadResponse
            {
                Url = stagedUrl,
                AssetType = normalizedType,
                FileName = fileName,
                ContentType = validation.ContentType,
                SizeBytes = data.LongLength,
                Width = validation.Width,
                Height = validation.Height,
                StagingId = safeStagingId,
                IsStaged = true
            };
        }

        public TenantAssetPromotionResult PromoteStagedAssetIfApplicable(
            string? assetUrl,
            string targetTenantSlug,
            string? publicBaseUrlOverride = null)
        {
            if (string.IsNullOrWhiteSpace(assetUrl))
            {
                return new TenantAssetPromotionResult { FinalUrl = string.Empty, WasPromoted = false };
            }

            var trimmedUrl = assetUrl.Trim();
            var match = StagedUrlExtractRegex.Match(trimmedUrl);
            if (!match.Success)
            {
                return new TenantAssetPromotionResult { FinalUrl = trimmedUrl, WasPromoted = false };
            }

            var stagingId = match.Groups[1].Value.ToLowerInvariant();
            var fileName = match.Groups[2].Value.ToLowerInvariant();
            var assetType = match.Groups[3].Value.ToLowerInvariant();

            if (!StagingIdRegex.IsMatch(stagingId) || !AssetFileNameRegex.IsMatch(fileName))
            {
                return new TenantAssetPromotionResult { FinalUrl = trimmedUrl, WasPromoted = false };
            }

            var normalizedSlug = ValidateAndNormalizeTenantSlug(targetTenantSlug);
            var stagingRoot = ResolveContainedPath(_storageRoot, StagingFolderName);
            var stagingDir = ResolveContainedPath(stagingRoot, stagingId);
            var stagedFilePath = ResolveContainedPath(stagingDir, fileName);

            if (!File.Exists(stagedFilePath))
            {
                throw new InvalidOperationException("Le fichier image temporaire n'existe plus. Veuillez le téléverser à nouveau.");
            }

            var tenantDir = ResolveContainedPath(_storageRoot, normalizedSlug);
            Directory.CreateDirectory(tenantDir);

            var destPath = ResolveContainedPath(tenantDir, fileName);
            File.Move(stagedFilePath, destPath, overwrite: true);
            RemovePreviousAssetsOfType(tenantDir, assetType, fileName);

            var baseUrl = ResolvePublicBaseUrl(publicBaseUrlOverride);
            var finalUrl = $"{baseUrl}/{normalizedSlug}/{fileName}";

            return new TenantAssetPromotionResult
            {
                FinalUrl = finalUrl,
                PromotedFilePath = destPath,
                StagingId = stagingId,
                WasPromoted = true
            };
        }

        public StoredAssetFile? ResolveTenantAsset(string tenantSlug, string fileName)
        {
            if (string.IsNullOrWhiteSpace(tenantSlug) || string.IsNullOrWhiteSpace(fileName))
                return null;

            var normalizedSlug = tenantSlug.Trim().ToLowerInvariant();
            var normalizedFile = fileName.Trim().ToLowerInvariant();

            if (!TenantSlugRegex.IsMatch(normalizedSlug) || ReservedSlugs.Contains(normalizedSlug))
                return null;

            if (!AssetFileNameRegex.IsMatch(normalizedFile))
                return null;

            var tenantDir = ResolveContainedPath(_storageRoot, normalizedSlug);
            var fullPath = ResolveContainedPath(tenantDir, normalizedFile);

            if (!File.Exists(fullPath))
                return null;

            return new StoredAssetFile
            {
                FullPath = fullPath,
                FileName = normalizedFile,
                ContentType = ResolveContentTypeFromExtension(Path.GetExtension(normalizedFile))
            };
        }

        public StoredAssetFile? ResolveStagedAsset(string stagingId, string fileName)
        {
            if (string.IsNullOrWhiteSpace(stagingId) || string.IsNullOrWhiteSpace(fileName))
                return null;

            var normalizedStagingId = stagingId.Trim().ToLowerInvariant();
            var normalizedFile = fileName.Trim().ToLowerInvariant();

            if (!StagingIdRegex.IsMatch(normalizedStagingId) || !AssetFileNameRegex.IsMatch(normalizedFile))
                return null;

            var stagingRoot = ResolveContainedPath(_storageRoot, StagingFolderName);
            var stagingDir = ResolveContainedPath(stagingRoot, normalizedStagingId);
            var fullPath = ResolveContainedPath(stagingDir, normalizedFile);

            if (!File.Exists(fullPath))
                return null;

            return new StoredAssetFile
            {
                FullPath = fullPath,
                FileName = normalizedFile,
                ContentType = ResolveContentTypeFromExtension(Path.GetExtension(normalizedFile))
            };
        }

        public void DeleteFileIfExists(string? fullPath)
        {
            if (string.IsNullOrWhiteSpace(fullPath)) return;
            try
            {
                var resolved = Path.GetFullPath(fullPath);
                var rootPrefix = EnsureTrailingSeparator(_storageRoot);
                if (!resolved.StartsWith(rootPrefix, StringComparison.Ordinal))
                {
                    _logger.LogWarning("Blocked delete outside tenant asset storage root.");
                    return;
                }

                if (File.Exists(resolved))
                {
                    File.Delete(resolved);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to delete tenant asset file.");
            }
        }

        public void DeleteStagingDirectory(string? stagingId)
        {
            if (string.IsNullOrWhiteSpace(stagingId)) return;
            var normalized = stagingId.Trim().ToLowerInvariant();
            if (!StagingIdRegex.IsMatch(normalized)) return;

            try
            {
                var stagingRoot = ResolveContainedPath(_storageRoot, StagingFolderName);
                var stagingDir = ResolveContainedPath(stagingRoot, normalized);
                if (Directory.Exists(stagingDir))
                {
                    Directory.Delete(stagingDir, recursive: true);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to delete staging asset directory '{StagingId}'.", normalized);
            }
        }

        public void DeleteTenantDirectory(string? tenantSlug)
        {
            if (string.IsNullOrWhiteSpace(tenantSlug)) return;
            var normalized = tenantSlug.Trim().ToLowerInvariant();
            if (!TenantSlugRegex.IsMatch(normalized) || ReservedSlugs.Contains(normalized)) return;

            try
            {
                var tenantDir = ResolveContainedPath(_storageRoot, normalized);
                if (Directory.Exists(tenantDir))
                {
                    Directory.Delete(tenantDir, recursive: true);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to delete tenant asset directory '{TenantSlug}'.", normalized);
            }
        }

        public int CleanupStaleStagingDirectories(int maxAgeHours = 24)
        {
            int removed = 0;
            try
            {
                var stagingRoot = ResolveContainedPath(_storageRoot, StagingFolderName);
                if (!Directory.Exists(stagingRoot)) return 0;

                var cutoffUtc = DateTime.UtcNow.AddHours(-Math.Max(1, maxAgeHours));
                foreach (var dir in Directory.GetDirectories(stagingRoot))
                {
                    var dirInfo = new DirectoryInfo(dir);
                    if (dirInfo.LastWriteTimeUtc < cutoffUtc)
                    {
                        dirInfo.Delete(recursive: true);
                        removed++;
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Error during stale staging directory cleanup.");
            }
            return removed;
        }

        private string ResolvePublicBaseUrl(string? overrideUrl)
        {
            if (!string.IsNullOrWhiteSpace(overrideUrl))
            {
                return overrideUrl.Trim().TrimEnd('/');
            }
            return _publicBaseUrl;
        }

        private static string ValidateAndNormalizeTenantSlug(string tenantSlug)
        {
            if (string.IsNullOrWhiteSpace(tenantSlug))
            {
                throw new InvalidOperationException("Le slug du locataire est requis.");
            }

            var normalized = tenantSlug.Trim().ToLowerInvariant();
            if (!TenantSlugRegex.IsMatch(normalized) || ReservedSlugs.Contains(normalized))
            {
                throw new InvalidOperationException($"Le slug du locataire '{tenantSlug}' est invalide ou réservé.");
            }

            return normalized;
        }

        private static string ValidateStagingId(string stagingId)
        {
            var normalized = stagingId.Trim().ToLowerInvariant();
            if (!StagingIdRegex.IsMatch(normalized))
            {
                throw new InvalidOperationException("Identifiant de session de téléversement invalide.");
            }
            return normalized;
        }

        private static string NormalizeAssetType(string assetType)
        {
            var normalized = (assetType ?? string.Empty).Trim().ToLowerInvariant();
            if (normalized != "logo" && normalized != "favicon")
            {
                throw new InvalidOperationException("Type de ressource invalide. Utilisez 'logo' ou 'favicon'.");
            }
            return normalized;
        }

        private static async Task<byte[]> ReadBoundedBytesAsync(
            Stream stream,
            long declaredLength,
            string normalizedType,
            CancellationToken cancellationToken)
        {
            long maxBytes = normalizedType == "favicon"
                ? ImageContentValidator.MaxFaviconBytes
                : ImageContentValidator.MaxLogoBytes;

            if (declaredLength <= 0)
            {
                throw new InvalidOperationException("Le fichier sélectionné est vide.");
            }

            if (declaredLength > maxBytes)
            {
                string limitLabel = normalizedType == "favicon" ? "512 Ko" : "2 Mo";
                throw new InvalidOperationException($"La taille du fichier dépasse la limite autorisée ({limitLabel}).");
            }

            using var ms = new MemoryStream((int)Math.Min(declaredLength, maxBytes));
            byte[] buffer = new byte[81920];
            long totalRead = 0;
            int bytesRead;

            while ((bytesRead = await stream.ReadAsync(buffer, 0, buffer.Length, cancellationToken)) > 0)
            {
                totalRead += bytesRead;
                if (totalRead > maxBytes)
                {
                    string limitLabel = normalizedType == "favicon" ? "512 Ko" : "2 Mo";
                    throw new InvalidOperationException($"La taille du fichier dépasse la limite autorisée ({limitLabel}).");
                }
                ms.Write(buffer, 0, bytesRead);
            }

            return ms.ToArray();
        }

        private static string GenerateServerFileName(string assetType, string canonicalExtension)
        {
            var randomHex = GenerateRandomHex(6); // 12 hex chars
            return $"{assetType}-{randomHex}{canonicalExtension}";
        }

        private static string GenerateRandomHex(int byteCount)
        {
            byte[] bytes = RandomNumberGenerator.GetBytes(byteCount);
            return Convert.ToHexString(bytes).ToLowerInvariant();
        }

        private static string ResolveContainedPath(string baseDir, string childSegment)
        {
            if (string.IsNullOrWhiteSpace(childSegment) ||
                childSegment.Contains("..") ||
                childSegment.Contains('/') ||
                childSegment.Contains('\\') ||
                Path.IsPathRooted(childSegment))
            {
                throw new InvalidOperationException("Chemin de fichier non autorisé.");
            }

            var canonicalBase = Path.GetFullPath(baseDir);
            var combined = Path.GetFullPath(Path.Combine(canonicalBase, childSegment));
            var basePrefix = EnsureTrailingSeparator(canonicalBase);

            if (!combined.StartsWith(basePrefix, StringComparison.Ordinal))
            {
                throw new InvalidOperationException("Tentative d'accès hors du répertoire de stockage autorisé.");
            }

            return combined;
        }

        private static string EnsureTrailingSeparator(string path)
        {
            return path.EndsWith(Path.DirectorySeparatorChar)
                ? path
                : path + Path.DirectorySeparatorChar;
        }

        private static async Task WriteAtomicallyAsync(string targetPath, byte[] data, CancellationToken cancellationToken)
        {
            var dir = Path.GetDirectoryName(targetPath)
                ?? throw new InvalidOperationException("Répertoire cible invalide.");
            var tempPath = Path.Combine(dir, $".tmp-{GenerateRandomHex(8)}");
            try
            {
                await File.WriteAllBytesAsync(tempPath, data, cancellationToken);
                if (!OperatingSystem.IsWindows())
                {
                    File.SetUnixFileMode(
                        tempPath,
                        UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.GroupRead | UnixFileMode.OtherRead);
                }
                File.Move(tempPath, targetPath, overwrite: true);
            }
            catch
            {
                if (File.Exists(tempPath))
                {
                    try { File.Delete(tempPath); } catch { /* ignore cleanup failure */ }
                }
                throw;
            }
        }

        private void RemovePreviousAssetsOfType(string directory, string assetType, string currentFileName)
        {
            try
            {
                var prefix = $"{assetType}-";
                foreach (var file in Directory.GetFiles(directory))
                {
                    var name = Path.GetFileName(file);
                    if (name.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) &&
                        !string.Equals(name, currentFileName, StringComparison.OrdinalIgnoreCase))
                    {
                        File.Delete(file);
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to clean up previous '{AssetType}' assets in '{Directory}'.", assetType, directory);
            }
        }

        private static string ResolveContentTypeFromExtension(string extension)
        {
            return extension.ToLowerInvariant() switch
            {
                ".png" => "image/png",
                ".jpg" or ".jpeg" => "image/jpeg",
                ".webp" => "image/webp",
                ".ico" => "image/x-icon",
                _ => "application/octet-stream"
            };
        }
    }
}
