using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using ms.admin.api.acya.common.Enums;
using ms.admin.api.acya.Controllers;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.core.Interfaces;
using ms.admin.api.acya.infrastructure;
using ms.admin.api.acya.infrastructure.Repositories;
using ms.admin.api.acya.infrastructure.Services;
using Xunit;

namespace ms.admin.api.acya.tests
{
    public class TenantAssetStorageTests : IDisposable
    {
        private readonly string _tempRoot;
        private readonly TenantAssetStorageService _storage;

        public TenantAssetStorageTests()
        {
            _tempRoot = Path.Combine(Path.GetTempPath(), $"acya-tenant-assets-test-{Guid.NewGuid():N}");
            Directory.CreateDirectory(_tempRoot);

            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["TenantAssets:StorageRoot"] = _tempRoot,
                    ["TenantAssets:PublicBaseUrl"] = "https://admin.acya.site/api/admin/tenant-assets"
                })
                .Build();

            _storage = new TenantAssetStorageService(config, NullLogger<TenantAssetStorageService>.Instance);
        }

        public void Dispose()
        {
            if (Directory.Exists(_tempRoot))
            {
                try { Directory.Delete(_tempRoot, recursive: true); } catch { }
            }
        }

        private static byte[] CreateMinimalPng(int width, int height)
        {
            // Minimal valid PNG header (signature + IHDR chunk with exact dimensions)
            var bytes = new byte[33];
            byte[] sig = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
            Buffer.BlockCopy(sig, 0, bytes, 0, 8);
            BinaryPrimitives.WriteInt32BigEndian(bytes.AsSpan(8, 4), 13); // IHDR length
            bytes[12] = (byte)'I';
            bytes[13] = (byte)'H';
            bytes[14] = (byte)'D';
            bytes[15] = (byte)'R';
            BinaryPrimitives.WriteInt32BigEndian(bytes.AsSpan(16, 4), width);
            BinaryPrimitives.WriteInt32BigEndian(bytes.AsSpan(20, 4), height);
            bytes[24] = 8; // bit depth
            bytes[25] = 6; // RGBA
            return bytes;
        }

        private static byte[] CreateMinimalIco(int width, int height)
        {
            var bytes = new byte[22];
            BinaryPrimitives.WriteUInt16LittleEndian(bytes.AsSpan(0, 2), 0); // reserved
            BinaryPrimitives.WriteUInt16LittleEndian(bytes.AsSpan(2, 2), 1); // type = ICO
            BinaryPrimitives.WriteUInt16LittleEndian(bytes.AsSpan(4, 2), 1); // count = 1
            bytes[6] = width >= 256 ? (byte)0 : (byte)width;
            bytes[7] = height >= 256 ? (byte)0 : (byte)height;
            return bytes;
        }

        [Fact]
        public async Task SaveTenantAsset_ValidPngLogo_StoresWithServerGeneratedNameAndReturnsPublicUrl()
        {
            var png = CreateMinimalPng(256, 128);
            await using var ms = new MemoryStream(png);

            var result = await _storage.SaveTenantAssetAsync(
                ms, png.Length, "image/png", "../../evil.png", "logo", "socobois");

            Assert.False(result.IsStaged);
            Assert.Equal("logo", result.AssetType);
            Assert.Equal("socobois", result.TenantSlug);
            Assert.Equal(256, result.Width);
            Assert.Equal(128, result.Height);
            Assert.Equal("image/png", result.ContentType);
            Assert.StartsWith("https://admin.acya.site/api/admin/tenant-assets/socobois/logo-", result.Url);
            Assert.EndsWith(".png", result.Url);
            Assert.DoesNotContain("evil", result.FileName);

            var resolved = _storage.ResolveTenantAsset("socobois", result.FileName);
            Assert.NotNull(resolved);
            Assert.True(File.Exists(resolved!.FullPath));
        }

        [Fact]
        public async Task SaveTenantAsset_ValidIcoFavicon_StoresCorrectly()
        {
            var ico = CreateMinimalIco(32, 32);
            await using var ms = new MemoryStream(ico);

            var result = await _storage.SaveTenantAssetAsync(
                ms, ico.Length, "image/x-icon", "favicon.ico", "favicon", "socobois");

            Assert.Equal("favicon", result.AssetType);
            Assert.Equal(32, result.Width);
            Assert.Equal(32, result.Height);
            Assert.Equal("image/x-icon", result.ContentType);
            Assert.EndsWith(".ico", result.FileName);
        }

        [Fact]
        public async Task SaveTenantAsset_ReplacingLogo_RemovesPreviousLogoButKeepsFavicon()
        {
            var logo1 = CreateMinimalPng(200, 100);
            var logo2 = CreateMinimalPng(300, 150);
            var fav = CreateMinimalIco(32, 32);

            var rLogo1 = await _storage.SaveTenantAssetAsync(new MemoryStream(logo1), logo1.Length, "image/png", "a.png", "logo", "alpha");
            var rFav = await _storage.SaveTenantAssetAsync(new MemoryStream(fav), fav.Length, "image/x-icon", "f.ico", "favicon", "alpha");
            var rLogo2 = await _storage.SaveTenantAssetAsync(new MemoryStream(logo2), logo2.Length, "image/png", "b.png", "logo", "alpha");

            Assert.Null(_storage.ResolveTenantAsset("alpha", rLogo1.FileName));
            Assert.NotNull(_storage.ResolveTenantAsset("alpha", rLogo2.FileName));
            Assert.NotNull(_storage.ResolveTenantAsset("alpha", rFav.FileName));
        }

        [Theory]
        [InlineData("<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>", "image/svg+xml", "logo.svg")]
        [InlineData("<?xml version=\"1.0\"?><svg></svg>", "image/png", "fake.png")]
        [InlineData("<html><script>alert(1)</script></html>", "image/png", "xss.png")]
        [InlineData("MZ\x90\x00\x03\x00\x00\x00", "image/png", "malware.png")]
        [InlineData("%PDF-1.7\n...", "image/png", "doc.png")]
        [InlineData("#!/bin/sh\nrm -rf /", "image/png", "shell.png")]
        public async Task SaveTenantAsset_RejectsSvgScriptsAndExecutables(string payload, string mime, string fileName)
        {
            var bytes = Encoding.UTF8.GetBytes(payload);
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                _storage.SaveTenantAssetAsync(new MemoryStream(bytes), bytes.Length, mime, fileName, "logo", "socobois"));
        }

        [Fact]
        public async Task SaveTenantAsset_RejectsOutOfRangeDimensionsAndOversizedFiles()
        {
            // Too small for logo (16x16 < 32x32)
            var tinyPng = CreateMinimalPng(16, 16);
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                _storage.SaveTenantAssetAsync(new MemoryStream(tinyPng), tinyPng.Length, "image/png", "tiny.png", "logo", "socobois"));

            // Too large for favicon (1024x1024 > 512x512)
            var hugeFav = CreateMinimalPng(1024, 1024);
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                _storage.SaveTenantAssetAsync(new MemoryStream(hugeFav), hugeFav.Length, "image/png", "huge.png", "favicon", "socobois"));

            // Oversized favicon (> 512 KB)
            var bigBytes = new byte[600 * 1024];
            Buffer.BlockCopy(CreateMinimalPng(64, 64), 0, bigBytes, 0, 33);
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                _storage.SaveTenantAssetAsync(new MemoryStream(bigBytes), bigBytes.Length, "image/png", "big.png", "favicon", "socobois"));
        }

        [Theory]
        [InlineData("../other")]
        [InlineData("..\\other")]
        [InlineData("admin")]
        [InlineData("_staging")]
        [InlineData("UPPER_CASE")]
        public async Task SaveTenantAsset_RejectsInvalidOrTraversalTenantSlugs(string badSlug)
        {
            var png = CreateMinimalPng(128, 128);
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                _storage.SaveTenantAssetAsync(new MemoryStream(png), png.Length, "image/png", "logo.png", "logo", badSlug));
        }

        [Fact]
        public async Task ResolveTenantAsset_BlocksCrossTenantAndTraversalAttempts()
        {
            var png = CreateMinimalPng(128, 128);
            var uploaded = await _storage.SaveTenantAssetAsync(new MemoryStream(png), png.Length, "image/png", "logo.png", "logo", "tenant-a");

            Assert.Null(_storage.ResolveTenantAsset("tenant-b", uploaded.FileName));
            Assert.Null(_storage.ResolveTenantAsset("tenant-a", "../tenant-a/" + uploaded.FileName));
            Assert.Null(_storage.ResolveTenantAsset("../tenant-a", uploaded.FileName));
            Assert.NotNull(_storage.ResolveTenantAsset("tenant-a", uploaded.FileName));
        }

        [Fact]
        public async Task EnterpriseProvisioning_FailedProvisioning_CleansUpPromotedAndStagedAssets()
        {
            var options = new DbContextOptionsBuilder<MasterDbContext>()
                .UseInMemoryDatabase($"AssetRollbackDb_{Guid.NewGuid():N}")
                .Options;
            await using var context = new MasterDbContext(options);
            var repo = new EnterpriseRepository(context);
            var failingProvisioner = new StubProvisioner(shouldSucceed: false);
            var emailStub = new StubEmailService();
            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:MasterConnection"] = "Host=localhost;Database=test;"
                })
                .Build();

            // Stage a logo first
            var png = CreateMinimalPng(200, 80);
            var staged = await _storage.SaveStagedAssetAsync(new MemoryStream(png), png.Length, "image/png", "logo.png", "logo", null);
            Assert.True(staged.IsStaged);
            Assert.NotNull(_storage.ResolveStagedAsset(staged.StagingId!, staged.FileName));

            var controller = new EnterpriseController(
                repo, failingProvisioner, context, config, emailStub,
                NullLogger<EnterpriseController>.Instance, _storage);

            var result = await controller.Create(new CreateTenantRequest
            {
                Name = "Rollback Test Corp",
                Slug = "rollback-corp",
                Email = "admin@rollback.test",
                Plan = TenantPlan.Starter,
                LogoUrl = staged.Url,
                AdminUsername = "admin",
                AdminEmail = "admin@rollback.test",
                AdminPassword = "StrongPassword123!"
            });

            var statusResult = Assert.IsType<ObjectResult>(result);
            Assert.Equal(500, statusResult.StatusCode);

            // Verify zero orphaned files in tenant dir OR staging dir
            Assert.Null(_storage.ResolveTenantAsset("rollback-corp", staged.FileName));
            Assert.Null(_storage.ResolveStagedAsset(staged.StagingId!, staged.FileName));
        }

        [Fact]
        public async Task EnterpriseProvisioning_Success_PromotesStagedAssetToTenantDirectory()
        {
            var options = new DbContextOptionsBuilder<MasterDbContext>()
                .UseInMemoryDatabase($"AssetPromoteDb_{Guid.NewGuid():N}")
                .Options;
            await using var context = new MasterDbContext(options);
            var repo = new EnterpriseRepository(context);
            var okProvisioner = new StubProvisioner(shouldSucceed: true);
            var emailStub = new StubEmailService();
            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:MasterConnection"] = "Host=localhost;Database=test;"
                })
                .Build();

            var png = CreateMinimalPng(200, 80);
            var staged = await _storage.SaveStagedAssetAsync(new MemoryStream(png), png.Length, "image/png", "logo.png", "logo", null);

            var controller = new EnterpriseController(
                repo, okProvisioner, context, config, emailStub,
                NullLogger<EnterpriseController>.Instance, _storage);

            var result = await controller.Create(new CreateTenantRequest
            {
                Name = "Promoted Corp",
                Slug = "promoted-corp",
                Email = "admin@promoted.test",
                Plan = TenantPlan.Starter,
                LogoUrl = staged.Url,
                AdminUsername = "admin",
                AdminEmail = "admin@promoted.test",
                AdminPassword = "StrongPassword123!"
            });

            var created = Assert.IsType<CreatedAtActionResult>(result);
            var ent = Assert.IsType<MasterEnterprise>(created.Value);

            Assert.StartsWith("https://admin.acya.site/api/admin/tenant-assets/promoted-corp/logo-", ent.LogoUrl);
            Assert.NotNull(_storage.ResolveTenantAsset("promoted-corp", staged.FileName));
            Assert.Null(_storage.ResolveStagedAsset(staged.StagingId!, staged.FileName));
        }

        private sealed class StubProvisioner : ITenantProvisioningService
        {
            private readonly bool _shouldSucceed;
            public StubProvisioner(bool shouldSucceed) => _shouldSucceed = shouldSucceed;

            public Task<bool> ProvisionTenantAsync(MasterEnterprise enterprise, string adminUsername, string adminEmail, string adminPassword)
                => Task.FromResult(_shouldSucceed);

            public Task<bool> ProvisionTenantAsync(MasterEnterprise enterprise, TenantProvisionDetails details)
                => Task.FromResult(_shouldSucceed);

            public Task<bool> DeprovisionTenantAsync(MasterEnterprise enterprise)
                => Task.FromResult(true);

            public Task<ProductionActivationResult> EnsureProductionLaborSchemaAsync(string schemaName)
                => Task.FromResult(new ProductionActivationResult { Success = true });
        }

        private sealed class StubEmailService : IEmailService
        {
            public Task<EmailLog> SendWelcomeEmailAsync(MasterEnterprise enterprise, string adminEmail, long? registrationId, string? correlationId, bool isResend = false)
                => Task.FromResult(new EmailLog());

            public Task<bool> ProcessDeliveryEventAsync(NormalizedEmailEventDto eventDto)
                => Task.FromResult(true);
        }
    }
}
