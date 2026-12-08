using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.DTOs.Authentication;
using ms.webapp.api.acya.core.Entities.Product;

namespace ms.webapp.api.acya.infrastructure.Repositories
{
  public enum MerchandiseFlagUpdateStatus
  {
    Success = 0,
    NotFound = 1,
    ServiceArticleRestricted = 2
  }

  public class MerchandiseRepository : CoreRepository<Merchandise, WoodAppContext>
  {
    public MerchandiseRepository(WoodAppContext context) : base(context)
    {

    }
    public new async Task<IEnumerable<MerchandiseDto>> GetAllAsync()
    {
      var all = await context.Merchandises
          .Include(m => m.Articles)
          .Where(_s => _s.IsDeleted == false)
          .ToListAsync();

      var allDtos = all.Select(m => new MerchandiseDto(m)).ToList();
      return allDtos!;
    }

    public async Task<IEnumerable<Merchandise>> GetByIdsAsync(IEnumerable<int?> ids)
    {
      if (ids == null || !ids.Any())
      {
        return Enumerable.Empty<Merchandise>();
      }

      var merchandises = await context.Merchandises
          .Include(m => m.Articles)
          .Where(m => ids.Contains(m.Id) && !m.IsDeleted)
          .ToListAsync();

      return merchandises;
    }

    public async Task<string> GetLastReferenceByArticle(string _ref)
    {
      if (!string.IsNullOrEmpty(_ref))
      {
        // Trim any double quotes from the input prefix to search consistently
        var cleanRef = _ref.Replace("\"", "").Trim();

        // Query database matching either the plain or quoted prefix
        var matching = await context.Merchandises
            .Where(m => m.PackageReference != null && 
                        !m.IsDeleted && 
                        (m.PackageReference.StartsWith(cleanRef) || m.PackageReference.StartsWith("\"" + cleanRef)))
            .ToListAsync();

        if (!matching.Any())
          return string.Empty;

        // Order in-memory by parsing the sequential integer increment to avoid alphabetical sorting issues (e.g. 9 vs 10)
        var ordered = matching
            .Select(m => {
                var cleanPackageRef = m.PackageReference!.Replace("\"", "").Trim();
                var parts = cleanPackageRef.Split('-');
                int increment = 0;
                if (parts.Length > 0 && int.TryParse(parts.Last(), out int parsedInc))
                {
                    increment = parsedInc;
                }
                return new { m.PackageReference, Increment = increment };
            })
            .OrderByDescending(x => x.Increment)
            .FirstOrDefault();

        return ordered != null 
            ? ordered.PackageReference.Replace("\"", "").Trim() 
            : string.Empty;
      }
      return string.Empty;
    }

    public async Task<Merchandise?> GetById(int? id)
    {
      var merchandise = await context.Merchandises
          .Include(m => m.Articles)
          .Include(m => m.Articles!.Thicknesses)
          .Include(m => m.Articles!.Widths)
          .Include(m => m.Articles!.FirstChildren)
          .Where(m => m.Id! == id)
          .SingleOrDefaultAsync();

      return merchandise;
    }

    public async Task<IEnumerable<int?>> GetIdsByPackageReference(DocumentDto dto)
    {
      var dtoMerchandiseReferences = dto.merchandises!
          .Where(m => m.article != null)
          .Select(m => new
          {
            ArticleId = m.article!.id,
            PackageReference = m.packagereference
          })
          .ToList();

      var articleIds = dtoMerchandiseReferences
          .Where(x => x.ArticleId.HasValue)
          .Select(x => x.ArticleId!.Value)
          .ToList();

      var matchedMerchandises = await context.Merchandises
          .Include(m => m.Articles)
          .Where(m => articleIds.Contains(m.Articles!.Id))
          .ToListAsync();

      var existingMerchandiseIds = matchedMerchandises
          .Where(dbMerch =>
              dtoMerchandiseReferences.Any(dtoItem =>
                  (dbMerch.PackageReference?.Replace("\"", "").Trim() == dtoItem.PackageReference?.Replace("\"", "").Trim()) &&
                  dbMerch.Articles!.Id == dtoItem.ArticleId))
          .Select(dbMerch => (int?)dbMerch.Id) // nullable int? for consistency with return type
          .ToList();

      return existingMerchandiseIds;
    }

    public async Task<PagedMerchandiseSettingsDto> GetPagedForSettingsAsync(MerchandiseSettingsQueryDto query)
    {
      var page = Math.Max(1, query.Page);
      var pageSize = Math.Clamp(query.PageSize, 1, 100);

      var baseQuery = context.Merchandises
          .AsNoTracking()
          .Include(m => m.Articles)
            .ThenInclude(a => a!.Parents)
          .Where(m => !m.IsDeleted);

      // Tenant-wide KPI summary across all non-deleted merchandises
      var summaryTotal = await baseQuery.CountAsync();
      var summaryInvoicible = await baseQuery.CountAsync(m => m.IsInvoicible);
      var summaryNegAllowed = await baseQuery.CountAsync(m => m.AllowNegativStock);

      var filteredQuery = baseQuery;

      if (!string.IsNullOrWhiteSpace(query.Search))
      {
        var term = query.Search.Trim().ToLower();
        filteredQuery = filteredQuery.Where(m =>
            (m.PackageReference != null && m.PackageReference.ToLower().Contains(term)) ||
            (m.Description != null && m.Description.ToLower().Contains(term)) ||
            (m.Articles != null && m.Articles.Reference != null && m.Articles.Reference.ToLower().Contains(term)) ||
            (m.Articles != null && m.Articles.Description != null && m.Articles.Description.ToLower().Contains(term)));
      }

      if (query.CategoryId.HasValue && query.CategoryId.Value > 0)
      {
        filteredQuery = filteredQuery.Where(m => m.Articles != null && m.Articles.ParentId == query.CategoryId.Value);
      }

      if (query.IsWood.HasValue)
      {
        filteredQuery = filteredQuery.Where(m => m.Articles != null && m.Articles.IsWood == query.IsWood.Value);
      }

      if (query.IsInvoicible.HasValue)
      {
        filteredQuery = filteredQuery.Where(m => m.IsInvoicible == query.IsInvoicible.Value);
      }

      if (query.AllowNegativStock.HasValue)
      {
        filteredQuery = filteredQuery.Where(m => m.AllowNegativStock == query.AllowNegativStock.Value);
      }

      var totalCount = await filteredQuery.CountAsync();

      var pagedEntities = await filteredQuery
          .OrderBy(m => m.Articles != null ? m.Articles.Reference : string.Empty)
          .ThenBy(m => m.PackageReference)
          .ThenBy(m => m.Id)
          .Skip((page - 1) * pageSize)
          .Take(pageSize)
          .ToListAsync();

      var pageIds = pagedEntities.Select(m => m.Id).ToList();
      var stockTotals = pageIds.Count > 0
          ? await context.Stocks
              .AsNoTracking()
              .Where(s => pageIds.Contains(s.MerchandiseId))
              .GroupBy(s => s.MerchandiseId)
              .Select(g => new { MerchandiseId = g.Key, Total = g.Sum(x => x.Quantity) })
              .ToDictionaryAsync(x => x.MerchandiseId, x => x.Total)
          : new Dictionary<int, double>();

      var items = pagedEntities.Select(m => MapToSettingsItemDto(m, stockTotals.TryGetValue(m.Id, out var qty) ? qty : 0)).ToList();

      return new PagedMerchandiseSettingsDto
      {
        Items = items,
        TotalCount = totalCount,
        Page = page,
        PageSize = pageSize,
        Summary = new MerchandiseSettingsSummaryDto
        {
          Total = summaryTotal,
          InvoicibleCount = summaryInvoicible,
          NonInvoicibleCount = summaryTotal - summaryInvoicible,
          NegativeStockAllowedCount = summaryNegAllowed
        }
      };
    }

    public async Task<(MerchandiseSettingsItemDto? Item, MerchandiseFlagUpdateStatus Status)> UpdateFlagsAsync(
        int id,
        UpdateMerchandiseFlagsDto dto,
        int updatedById)
    {
      var merchandise = await context.Merchandises
          .Include(m => m.Articles)
            .ThenInclude(a => a!.Parents)
          .FirstOrDefaultAsync(m => m.Id == id && !m.IsDeleted);

      if (merchandise == null)
      {
        return (null, MerchandiseFlagUpdateStatus.NotFound);
      }

      var isService = merchandise.Articles?.Type == ArticleType.Service;
      if (isService &&
          ((dto.IsInvoicible.HasValue && !dto.IsInvoicible.Value) ||
           (dto.AllowNegativStock.HasValue && !dto.AllowNegativStock.Value)))
      {
        return (null, MerchandiseFlagUpdateStatus.ServiceArticleRestricted);
      }

      if (dto.IsInvoicible.HasValue)
      {
        merchandise.IsInvoicible = dto.IsInvoicible.Value;
      }

      if (dto.AllowNegativStock.HasValue)
      {
        merchandise.AllowNegativStock = dto.AllowNegativStock.Value;
      }

      merchandise.UpdatedById = updatedById;
      await context.SaveChangesAsync();

      var stockTotal = await context.Stocks
          .AsNoTracking()
          .Where(s => s.MerchandiseId == merchandise.Id)
          .SumAsync(s => (double?)s.Quantity) ?? 0;

      return (MapToSettingsItemDto(merchandise, stockTotal), MerchandiseFlagUpdateStatus.Success);
    }

    public async Task<BulkUpdateMerchandiseFlagsResultDto> BulkUpdateFlagsAsync(
        BulkUpdateMerchandiseFlagsDto dto,
        int updatedById)
    {
      var distinctIds = dto.MerchandiseIds
          .Where(id => id > 0)
          .Distinct()
          .ToList();

      if (distinctIds.Count == 0)
      {
        return new BulkUpdateMerchandiseFlagsResultDto();
      }

      var merchandises = await context.Merchandises
          .Include(m => m.Articles)
          .Where(m => distinctIds.Contains(m.Id) && !m.IsDeleted)
          .ToListAsync();

      var updatedCount = 0;
      var skippedServiceCount = 0;
      var disablesAnyFlag =
          (dto.IsInvoicible.HasValue && !dto.IsInvoicible.Value) ||
          (dto.AllowNegativStock.HasValue && !dto.AllowNegativStock.Value);

      foreach (var merchandise in merchandises)
      {
        var isService = merchandise.Articles?.Type == ArticleType.Service;
        if (isService && disablesAnyFlag)
        {
          skippedServiceCount++;
          continue;
        }

        if (dto.IsInvoicible.HasValue)
        {
          merchandise.IsInvoicible = dto.IsInvoicible.Value;
        }

        if (dto.AllowNegativStock.HasValue)
        {
          merchandise.AllowNegativStock = dto.AllowNegativStock.Value;
        }

        merchandise.UpdatedById = updatedById;
        updatedCount++;
      }

      if (updatedCount > 0)
      {
        await context.SaveChangesAsync();
      }

      return new BulkUpdateMerchandiseFlagsResultDto
      {
        UpdatedCount = updatedCount,
        SkippedServiceCount = skippedServiceCount,
        NotFoundCount = distinctIds.Count - merchandises.Count
      };
    }

    private static MerchandiseSettingsItemDto MapToSettingsItemDto(Merchandise m, double totalStockQuantity)
    {
      var articleType = m.Articles?.Type ?? ArticleType.Merchandise;
      return new MerchandiseSettingsItemDto
      {
        Id = m.Id,
        PackageReference = m.PackageReference ?? string.Empty,
        Description = m.Description,
        ArticleId = m.ArticleId,
        ArticleReference = m.Articles?.Reference ?? string.Empty,
        ArticleDescription = m.Articles?.Description,
        Unit = m.Articles?.Unit,
        CategoryId = m.Articles?.ParentId ?? 0,
        CategoryName = m.Articles?.Parents?.Description ?? m.Articles?.Parents?.Reference ?? string.Empty,
        IsWood = m.Articles?.IsWood ?? false,
        ArticleType = articleType,
        IsService = articleType == ArticleType.Service,
        IsInvoicible = m.IsInvoicible,
        AllowNegativStock = m.AllowNegativStock,
        TotalStockQuantity = Math.Round(totalStockQuantity, 3),
        UpdatedById = m.UpdatedById
      };
    }
  }
}
