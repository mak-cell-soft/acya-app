using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using System.IO;
using System.Text;
using ms.admin.api.acya.core.DTOs;

namespace ms.admin.api.acya.infrastructure.Services
{
    /// <summary>
    /// Validates uploaded tenant branding images using binary magic-byte inspection
    /// and header dimension parsing (PNG, JPEG, WebP, ICO). Explicitly rejects SVG,
    /// HTML/XML, scripts, executables, and unsupported formats.
    /// </summary>
    public static class ImageContentValidator
    {
        public const long MaxLogoBytes = 2 * 1024 * 1024; // 2 MB
        public const long MaxFaviconBytes = 512 * 1024;   // 512 KB

        public const int MinLogoDimension = 32;
        public const int MaxLogoDimension = 2048;

        public const int MinFaviconDimension = 16;
        public const int MaxFaviconDimension = 512;

        private static readonly HashSet<string> LogoAllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "image/png",
            "image/jpeg",
            "image/jpg",
            "image/webp"
        };

        private static readonly HashSet<string> FaviconAllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "image/png",
            "image/x-icon",
            "image/vnd.microsoft.icon",
            "image/webp"
        };

        public static TenantAssetValidationResult Validate(
            byte[] data,
            string assetType,
            string? declaredContentType,
            string? originalFileName)
        {
            if (data == null || data.Length == 0)
            {
                return Fail("Le fichier fourni est vide.");
            }

            var normalizedType = (assetType ?? string.Empty).Trim().ToLowerInvariant();
            if (normalizedType != "logo" && normalizedType != "favicon")
            {
                return Fail("Type de ressource invalide. Valeurs autorisées : 'logo' ou 'favicon'.");
            }

            bool isFavicon = normalizedType == "favicon";
            long maxBytes = isFavicon ? MaxFaviconBytes : MaxLogoBytes;
            if (data.Length > maxBytes)
            {
                string limitLabel = isFavicon ? "512 Ko" : "2 Mo";
                return Fail($"La taille du fichier dépasse la limite autorisée ({limitLabel}).");
            }

            // Explicitly reject SVG / XML / HTML / script / executable signatures
            if (LooksLikeSvgOrTextMarkup(data) || LooksLikeExecutableOrArchive(data))
            {
                return Fail("Format de fichier rejeté pour des raisons de sécurité (SVG, scripts et exécutables non autorisés).");
            }

            if (!string.IsNullOrWhiteSpace(declaredContentType))
            {
                var cleanMime = declaredContentType.Split(';')[0].Trim();
                if (cleanMime.Contains("svg", StringComparison.OrdinalIgnoreCase))
                {
                    return Fail("Les fichiers SVG ne sont pas autorisés.");
                }

                var allowedMimes = isFavicon ? FaviconAllowedMimeTypes : LogoAllowedMimeTypes;
                if (!allowedMimes.Contains(cleanMime))
                {
                    return Fail(isFavicon
                        ? "Type MIME non autorisé pour un favicon. Formats acceptés : PNG, ICO, WebP."
                        : "Type MIME non autorisé pour un logo. Formats acceptés : PNG, JPEG, WebP.");
                }
            }

            if (!string.IsNullOrWhiteSpace(originalFileName))
            {
                var ext = Path.GetExtension(originalFileName).Trim().ToLowerInvariant();
                if (ext == ".svg" || ext == ".svgz" || ext == ".html" || ext == ".htm" || ext == ".js" || ext == ".php" || ext == ".exe" || ext == ".sh")
                {
                    return Fail("Extension de fichier non autorisée.");
                }
            }

            // Inspect actual binary content & dimensions
            if (TryParsePng(data, out int pngW, out int pngH))
            {
                return ValidateDimensions(pngW, pngH, isFavicon, ".png", "image/png");
            }

            if (!isFavicon && TryParseJpeg(data, out int jpgW, out int jpgH))
            {
                return ValidateDimensions(jpgW, jpgH, isFavicon, ".jpg", "image/jpeg");
            }

            if (TryParseWebP(data, out int webpW, out int webpH))
            {
                return ValidateDimensions(webpW, webpH, isFavicon, ".webp", "image/webp");
            }

            if (isFavicon && TryParseIco(data, out int icoW, out int icoH))
            {
                return ValidateDimensions(icoW, icoH, isFavicon, ".ico", "image/x-icon");
            }

            return Fail(isFavicon
                ? "Le contenu du fichier ne correspond pas à une image valide (PNG, ICO ou WebP requis)."
                : "Le contenu du fichier ne correspond pas à une image valide (PNG, JPEG ou WebP requis).");
        }

        private static TenantAssetValidationResult ValidateDimensions(
            int width,
            int height,
            bool isFavicon,
            string extension,
            string contentType)
        {
            int minDim = isFavicon ? MinFaviconDimension : MinLogoDimension;
            int maxDim = isFavicon ? MaxFaviconDimension : MaxLogoDimension;

            if (width < minDim || height < minDim || width > maxDim || height > maxDim)
            {
                return Fail(
                    $"Dimensions d'image non conformes ({width}x{height} px). " +
                    $"Plage autorisée : {minDim}x{minDim} px à {maxDim}x{maxDim} px.");
            }

            return new TenantAssetValidationResult
            {
                IsValid = true,
                CanonicalExtension = extension,
                ContentType = contentType,
                Width = width,
                Height = height
            };
        }

        private static bool LooksLikeSvgOrTextMarkup(byte[] data)
        {
            int sampleLen = Math.Min(data.Length, 512);
            var prefix = Encoding.UTF8.GetString(data, 0, sampleLen).TrimStart('\uFEFF', ' ', '\t', '\r', '\n');
            if (prefix.StartsWith("<svg", StringComparison.OrdinalIgnoreCase) ||
                prefix.StartsWith("<?xml", StringComparison.OrdinalIgnoreCase) ||
                prefix.StartsWith("<!DOCTYPE", StringComparison.OrdinalIgnoreCase) ||
                prefix.StartsWith("<html", StringComparison.OrdinalIgnoreCase) ||
                prefix.StartsWith("<script", StringComparison.OrdinalIgnoreCase) ||
                prefix.StartsWith("<?php", StringComparison.OrdinalIgnoreCase) ||
                prefix.Contains("<svg", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
            return false;
        }

        private static bool LooksLikeExecutableOrArchive(byte[] data)
        {
            if (data.Length < 4) return false;
            // PE/MZ executable
            if (data[0] == 0x4D && data[1] == 0x5A) return true;
            // ELF binary
            if (data[0] == 0x7F && data[1] == 0x45 && data[2] == 0x4C && data[3] == 0x46) return true;
            // Shebang script (#!)
            if (data[0] == 0x23 && data[1] == 0x21) return true;
            // PDF (%PDF)
            if (data[0] == 0x25 && data[1] == 0x50 && data[2] == 0x44 && data[3] == 0x46) return true;
            // ZIP / Office (PK\x03\x04)
            if (data[0] == 0x50 && data[1] == 0x4B && data[2] == 0x03 && data[3] == 0x04) return true;
            return false;
        }

        private static bool TryParsePng(byte[] data, out int width, out int height)
        {
            width = 0;
            height = 0;
            if (data.Length < 24) return false;

            // PNG signature: 89 50 4E 47 0D 0A 1A 0A
            if (data[0] != 0x89 || data[1] != 0x50 || data[2] != 0x4E || data[3] != 0x47 ||
                data[4] != 0x0D || data[5] != 0x0A || data[6] != 0x1A || data[7] != 0x0A)
            {
                return false;
            }

            // IHDR chunk marker at bytes 12..15
            if (data[12] != 0x49 || data[13] != 0x48 || data[14] != 0x44 || data[15] != 0x52)
            {
                return false;
            }

            width = BinaryPrimitives.ReadInt32BigEndian(data.AsSpan(16, 4));
            height = BinaryPrimitives.ReadInt32BigEndian(data.AsSpan(20, 4));
            return width > 0 && height > 0;
        }

        private static bool TryParseJpeg(byte[] data, out int width, out int height)
        {
            width = 0;
            height = 0;
            if (data.Length < 4 || data[0] != 0xFF || data[1] != 0xD8) return false;

            int offset = 2;
            while (offset + 4 < data.Length)
            {
                // Skip fill bytes
                while (offset < data.Length && data[offset] == 0xFF)
                {
                    offset++;
                }
                if (offset >= data.Length) break;

                byte marker = data[offset++];

                // Standalone markers without length
                if (marker == 0xD8 || marker == 0xD9 || marker == 0x01 || (marker >= 0xD0 && marker <= 0xD7))
                {
                    continue;
                }

                if (offset + 2 > data.Length) break;
                int segmentLength = BinaryPrimitives.ReadUInt16BigEndian(data.AsSpan(offset, 2));
                if (segmentLength < 2 || offset + segmentLength > data.Length) break;

                // SOF0, SOF1, SOF2 (baseline, extended, progressive)
                if (marker == 0xC0 || marker == 0xC1 || marker == 0xC2)
                {
                    if (offset + 7 > data.Length) return false;
                    height = BinaryPrimitives.ReadUInt16BigEndian(data.AsSpan(offset + 3, 2));
                    width = BinaryPrimitives.ReadUInt16BigEndian(data.AsSpan(offset + 5, 2));
                    return width > 0 && height > 0;
                }

                offset += segmentLength;
            }

            return false;
        }

        private static bool TryParseWebP(byte[] data, out int width, out int height)
        {
            width = 0;
            height = 0;
            if (data.Length < 30) return false;

            // RIFF .... WEBP
            if (data[0] != 'R' || data[1] != 'I' || data[2] != 'F' || data[3] != 'F' ||
                data[8] != 'W' || data[9] != 'E' || data[10] != 'B' || data[11] != 'P')
            {
                return false;
            }

            string chunk = Encoding.ASCII.GetString(data, 12, 4);
            if (chunk == "VP8 ")
            {
                // Lossy VP8 bitstream header starts at byte 20; sync code 9D 01 2A at 23..25
                if (data.Length < 30 || data[23] != 0x9D || data[24] != 0x01 || data[25] != 0x2A)
                {
                    return false;
                }
                width = BinaryPrimitives.ReadUInt16LittleEndian(data.AsSpan(26, 2)) & 0x3FFF;
                height = BinaryPrimitives.ReadUInt16LittleEndian(data.AsSpan(28, 2)) & 0x3FFF;
                return width > 0 && height > 0;
            }

            if (chunk == "VP8L")
            {
                // Lossless VP8L: signature byte 0x2F at offset 20, 4-byte packed dims at 21..24
                if (data.Length < 25 || data[20] != 0x2F) return false;
                uint bits = BinaryPrimitives.ReadUInt32LittleEndian(data.AsSpan(21, 4));
                width = (int)(bits & 0x3FFF) + 1;
                height = (int)((bits >> 14) & 0x3FFF) + 1;
                return width > 0 && height > 0;
            }

            if (chunk == "VP8X")
            {
                // Extended WebP: 24-bit width-1 at 24..26, 24-bit height-1 at 27..29
                if (data.Length < 30) return false;
                width = 1 + (data[24] | (data[25] << 8) | (data[26] << 16));
                height = 1 + (data[27] | (data[28] << 8) | (data[29] << 16));
                return width > 0 && height > 0;
            }

            return false;
        }

        private static bool TryParseIco(byte[] data, out int width, out int height)
        {
            width = 0;
            height = 0;
            // ICONDIR (6 bytes) + at least one ICONDIRENTRY (16 bytes)
            if (data.Length < 22) return false;

            ushort reserved = BinaryPrimitives.ReadUInt16LittleEndian(data.AsSpan(0, 2));
            ushort type = BinaryPrimitives.ReadUInt16LittleEndian(data.AsSpan(2, 2));
            ushort count = BinaryPrimitives.ReadUInt16LittleEndian(data.AsSpan(4, 2));

            if (reserved != 0 || type != 1 || count == 0 || count > 64)
            {
                return false;
            }

            if (data.Length < 6 + count * 16) return false;

            // Pick the largest icon entry dimensions
            int maxW = 0;
            int maxH = 0;
            for (int i = 0; i < count; i++)
            {
                int entryOffset = 6 + i * 16;
                int w = data[entryOffset] == 0 ? 256 : data[entryOffset];
                int h = data[entryOffset + 1] == 0 ? 256 : data[entryOffset + 1];
                if (w * h > maxW * maxH)
                {
                    maxW = w;
                    maxH = h;
                }
            }

            width = maxW;
            height = maxH;
            return width > 0 && height > 0;
        }

        private static TenantAssetValidationResult Fail(string message)
        {
            return new TenantAssetValidationResult
            {
                IsValid = false,
                ErrorMessage = message
            };
        }
    }
}
