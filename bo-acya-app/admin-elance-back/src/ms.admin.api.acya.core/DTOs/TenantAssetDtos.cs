using System;

namespace ms.admin.api.acya.core.DTOs
{
    public class TenantAssetUploadResponse
    {
        public string Url { get; set; } = string.Empty;
        public string AssetType { get; set; } = string.Empty;
        public string FileName { get; set; } = string.Empty;
        public string ContentType { get; set; } = string.Empty;
        public long SizeBytes { get; set; }
        public int Width { get; set; }
        public int Height { get; set; }
        public string? TenantSlug { get; set; }
        public string? StagingId { get; set; }
        public bool IsStaged { get; set; }
    }

    public class TenantAssetValidationResult
    {
        public bool IsValid { get; set; }
        public string? ErrorMessage { get; set; }
        public string CanonicalExtension { get; set; } = string.Empty;
        public string ContentType { get; set; } = string.Empty;
        public int Width { get; set; }
        public int Height { get; set; }
    }

    public class TenantAssetPromotionResult
    {
        public string FinalUrl { get; set; } = string.Empty;
        public string? PromotedFilePath { get; set; }
        public string? StagingId { get; set; }
        public bool WasPromoted { get; set; }
    }

    public class StoredAssetFile
    {
        public string FullPath { get; set; } = string.Empty;
        public string ContentType { get; set; } = string.Empty;
        public string FileName { get; set; } = string.Empty;
    }
}
