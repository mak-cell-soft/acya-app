using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.common;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Interfaces;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.infrastructure.Repositories;
using Microsoft.Extensions.Logging;

namespace ms.webapp.api.acya.api.Controllers
{
  public class ArticleController : BaseApiController
  {
    private readonly ArticleRepository _repository;
    private readonly SellPriceHistoryRepository _repositoryPriceHistory;
    private readonly WoodAppContext _context;
    private readonly IAppNotificationService _notificationService;
    private readonly ILogger<ArticleController> _logger;

    public ArticleController(
        ArticleRepository repository, 
        SellPriceHistoryRepository repositoryPriceHistory,
        WoodAppContext context,
        IAppNotificationService notificationService,
        ILogger<ArticleController> logger)
    {
      _repository = repository;
      _repositoryPriceHistory = repositoryPriceHistory;
      _context = context;
      _notificationService = notificationService;
      _logger = logger;
    }

    [HttpGet("units")]
    public ActionResult GetUnits()
    {
      return Ok(new
      {
        merchandise = MeasurementUnits.MerchandiseUnits,
        service = MeasurementUnits.ServiceUnits
      });
    }

    [HttpPost("Add")]
    public async Task<ActionResult<ArticleDto>> Add(ArticleDto articleDto)
    {
      // Check if the article with the given reference already exists
      var existingArticle = await _repository.GetByReference(articleDto.reference!);
      if (existingArticle != null)
      {
        return Conflict("Article with Given Reference Already exists");
      }

      // Normalize and validate measurement unit
      if (articleDto.type != ArticleType.Service && articleDto.iswood)
      {
        articleDto.unit = "M3";
      }
      else if (string.IsNullOrWhiteSpace(articleDto.unit))
      {
        articleDto.unit = MeasurementUnits.GetDefaultUnit(articleDto.type, articleDto.iswood);
      }
      else if (MeasurementUnits.TryNormalize(articleDto.unit, articleDto.type, out var normalizedUnit))
      {
        articleDto.unit = normalizedUnit;
      }
      else
      {
        return BadRequest(new
        {
          message = $"Unité de mesure non reconnue : '{articleDto.unit}'.",
          code = "INVALID_MEASUREMENT_UNIT"
        });
      }

      // Create the new article
      var newArticle = new Article(articleDto);
      var addedArticle = await _repository.Add(newArticle);

      if (addedArticle == null)
      {
        return BadRequest("Failed to add the new article: SaveChanges returned 0");
      }

      // Update the article DTO with the ID from the added article
      articleDto.id = addedArticle.Id;

      // Attempt to add the sell price history
      var sellPriceHistory = new SellPriceHistory
      {
        PriceValue = (double)(addedArticle.SellPriceTTC ?? 0),
        Description = addedArticle.Description,
        CreationDate = addedArticle.CreationDate,
        UpdateDate = addedArticle.UpdateDate,
        IsDeleted = addedArticle.IsDeleted,
        ArticleId = addedArticle.Id,
        UpdatedBy = addedArticle.UpdatedBy
      };

      var addedSellHistory = await _repositoryPriceHistory.Add(sellPriceHistory);

      // If history is not added, return error
      if (addedSellHistory == null)
      {
        return NotFound("Failed to add sell price history: SaveChanges returned 0");
      }

      // Update the added article with the history ID and save it back to the repository
      addedArticle.SellHistoryId = addedSellHistory.Id;
      var updatedArticle = await _repository.Update(addedArticle);

      if (updatedArticle == null)
      {
        return BadRequest("Failed to update the article with the history ID: SaveChanges returned 0");
      }

      // Return the created article with its history
      return CreatedAtAction(nameof(Get), new { articleDto!.id }, articleDto);
    }


    [HttpGet("{id}")]
    public async Task<ActionResult> Get(int id)
    {
      var _article = await _repository.GetById(id);
      if (_article == null)
      {
        return NotFound();
      }
      return Ok();
    }

    [HttpGet("LastPurchasePrice/{id}")]
    public async Task<ActionResult<double>> GetLastPurchasePrice(int id)
    {
      var price = await _repository.GetLastPurchasePrice(id);
      return Ok(price);
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<ArticleDto?>> Put(int id, ArticleDto dto)
    {
      // Fetch the existing entity by id
      var existingArticle = await _repository.GetById(id);
      if (existingArticle == null)
      {
        return NotFound();
      }

      // Capture old values for comparison
      string oldReference = existingArticle.Reference ?? string.Empty;
      double oldSellPriceHT = existingArticle.SellPriceHT ?? 0;
      double oldSellPriceTTC = existingArticle.SellPriceTTC ?? 0;

      // Check if there's another article with the same reference but a different ID
      var articleWithSameReference = await _repository.GetByReference(dto.reference!);
      if (articleWithSameReference != null && articleWithSameReference.Id != id)
      {
        return Conflict(new { message = "Un article portant la même référence existe déjà." });
      }

      // Enforce wood unit invariant
      if (dto.type != ArticleType.Service && dto.iswood)
      {
        dto.unit = "M3";
      }

      var existingUnitRaw = existingArticle.Unit?.Trim() ?? string.Empty;
      var incomingUnitRaw = dto.unit?.Trim() ?? string.Empty;

      // Determine whether the unit or wood flag is actually changing
      string effectiveExistingUnit = MeasurementUnits.TryNormalizeAny(existingUnitRaw, out var normExisting)
          ? normExisting
          : existingUnitRaw;

      bool unitExplicitlyChanged;
      if (string.IsNullOrEmpty(incomingUnitRaw))
      {
        // Preserve existing unit if omitted
        dto.unit = existingArticle.Unit;
        unitExplicitlyChanged = false;
      }
      else if (string.Equals(incomingUnitRaw, existingUnitRaw, StringComparison.OrdinalIgnoreCase))
      {
        // Unchanged (preserves legacy unit values unless explicitly modified)
        dto.unit = existingArticle.Unit;
        unitExplicitlyChanged = false;
      }
      else if (MeasurementUnits.TryNormalize(incomingUnitRaw, dto.type, out var normalizedIncoming))
      {
        dto.unit = normalizedIncoming;
        unitExplicitlyChanged = !string.Equals(normalizedIncoming, effectiveExistingUnit, StringComparison.OrdinalIgnoreCase);
      }
      else
      {
        return BadRequest(new
        {
          message = $"Unité de mesure non reconnue : '{dto.unit}'.",
          code = "INVALID_MEASUREMENT_UNIT"
        });
      }

      bool isWoodChanged = existingArticle.IsWood != dto.iswood;

      if (unitExplicitlyChanged || isWoodChanged)
      {
        var merchandiseIds = await _context.Merchandises
            .Where(m => m.ArticleId == id)
            .Select(m => m.Id)
            .ToListAsync();

        // Check ALL historical document and stock movement sources (even if current stock balance is zero):
        // - DocumentMerchandises: sales, purchases, inventory adjustments, stock transfer exit/receipt docs
        // - Stocks: any stock record ever created for this article (including 0-balance rows)
        // - ProductionInputs / ProductionSteps: manufacturing consumptions and outputs
        // - ChantierMaterialConsumptions: construction site material consumptions
        // - PurchasePriceHistories / SalesPriceHistories: transactional price histories
        bool hasHistoricalUsage =
            (merchandiseIds.Count > 0 && (
                await _context.DocumentMerchandises.AnyAsync(dm => dm.MerchandiseId.HasValue && merchandiseIds.Contains(dm.MerchandiseId.Value)) ||
                await _context.Stocks.AnyAsync(s => merchandiseIds.Contains(s.MerchandiseId)) ||
                await _context.ProductionInputs.AnyAsync(pi => merchandiseIds.Contains(pi.MerchandiseId)) ||
                await _context.ProductionSteps.AnyAsync(ps => ps.OutputMerchandiseId.HasValue && merchandiseIds.Contains(ps.OutputMerchandiseId.Value)) ||
                await _context.ChantierMaterialConsumptions.AnyAsync(c => c.MerchandiseId.HasValue && merchandiseIds.Contains(c.MerchandiseId.Value))
            )) ||
            await _context.ChantierMaterialConsumptions.AnyAsync(c => c.ArticleId == id) ||
            await _context.PurchasePriceHistories.AnyAsync(p => p.ArticleId == id) ||
            await _context.SalesPriceHistories.AnyAsync(s => s.ArticleId == id);

        if (hasHistoricalUsage)
        {
          return Conflict(new
          {
            message = "Impossible de modifier l'unité de mesure ou le type bois d'un article ayant déjà des documents historiques ou des mouvements de stock.",
            code = "ARTICLE_UNIT_IMMUTABLE"
          });
        }
      }

      // Update the properties using the constructor
      existingArticle.UpdateFromDto(dto);

      // Update the entity in the repository
      var updatedEntity = await _repository.Update(existingArticle);
      if (updatedEntity != null)
      {
        string newReference = updatedEntity.Reference ?? string.Empty;
        double newSellPriceHT = updatedEntity.SellPriceHT ?? 0;
        double newSellPriceTTC = updatedEntity.SellPriceTTC ?? 0;

        bool referenceChanged = !string.Equals(oldReference, newReference, StringComparison.OrdinalIgnoreCase);
        bool priceHTChanged = Math.Abs(oldSellPriceHT - newSellPriceHT) > 0.0001;
        bool priceTTCChanged = Math.Abs(oldSellPriceTTC - newSellPriceTTC) > 0.0001;
        bool priceChanged = priceHTChanged || priceTTCChanged;

        if (referenceChanged || priceChanged)
        {
          try
          {
            string updaterName = "Un utilisateur";
            if (updatedEntity.UpdatedBy > 0)
            {
              var user = await _context.AppUsers
                  .Include(u => u.Persons)
                  .FirstOrDefaultAsync(u => u.Id == updatedEntity.UpdatedBy);

              if (user != null)
              {
                var person = user.Persons;
                if (person != null && (!string.IsNullOrEmpty(person.Firstname) || !string.IsNullOrEmpty(person.Lastname)))
                {
                  updaterName = $"{person.Firstname} {person.Lastname}".Trim();
                }
                else if (person != null && !string.IsNullOrEmpty(person.FullName))
                {
                  updaterName = person.FullName;
                }
                else if (!string.IsNullOrEmpty(user.Login))
                {
                  updaterName = user.Login;
                }
              }
            }

            var changes = new List<string>();
            if (referenceChanged)
            {
              changes.Add($"Code: '{oldReference}' → '{newReference}'");
            }
            if (priceChanged)
            {
              changes.Add($"Prix de vente HT: {oldSellPriceHT:N3} DT → {newSellPriceHT:N3} DT (TTC: {newSellPriceTTC:N3} DT)");
            }

            string displayRef = !string.IsNullOrEmpty(newReference) ? newReference : oldReference;
            string title = $"Mise à jour Article ({displayRef})";
            string message = $"{updaterName} a mis à jour l'article ({displayRef}) : {string.Join(" | ", changes)}.";

            await _notificationService.NotifyAsync(
              title: title,
              message: message,
              type: NotificationType.Info,
              priority: NotificationPriority.Normal,
              relatedEntityId: id.ToString(),
              relatedEntityType: "Article"
            );
          }
          catch (Exception ex)
          {
            _logger.LogError(ex, "Erreur lors de l'envoi de la notification de mise à jour d'article {ArticleId}", id);
          }
        }

        // Record sell price history if price changed
        if (dto.sellprice_ttc > 0)
        {
            var sellPriceHistory = new SellPriceHistory
            {
                PriceValue = dto.sellprice_ttc,
                ArticleId = updatedEntity.Id,
                UpdatedBy = updatedEntity.UpdatedBy,
                CreationDate = DateTime.UtcNow,
                UpdateDate = DateTime.UtcNow,
                IsDeleted = false
            };
            await _repositoryPriceHistory.Add(sellPriceHistory);
        }

        var updatedDto = new ArticleDto(updatedEntity);
        return Ok(updatedDto);
      }
      return NoContent();
    }

    /**
     * return all Articles where IsDeleted == false;
     * 
     */

    [HttpGet]
    public async Task<ActionResult<IEnumerable<ArticleDto>>> GetAll()
    {
      var allDtos = await _repository.GetAllAsync();
      return Ok(allDtos);
    }

    /**
    * Delete Soft just update isdeleted flag by true;
    * 
    */

    [HttpDelete("DeleteSoft/{id}")]
    public async Task<ActionResult> DeleteSoft(int id)
    {
      var _a = await _repository.GetById(id);
      if (_a == null)
      {
        return NotFound();
      }
      _a.IsDeleted = true;
      var updateDel = await _repository.Update(_a);
      return Ok();
    }

    [HttpGet("{id}/purchase-history")]
    public async Task<ActionResult<IEnumerable<PurchasePriceHistoryDto>>> GetPurchaseHistory(int id)
    {
        var history = await _repository.GetPurchaseHistory(id);
        var dtos = history.Select(h => new PurchasePriceHistoryDto(h));
        return Ok(dtos);
    }

    [HttpGet("{id}/sales-history")]
    public async Task<ActionResult<IEnumerable<SalesPriceHistoryDto>>> GetSalesHistory(int id)
    {
        var history = await _repository.GetSalesHistory(id);
        var dtos = history.Select(h => new SalesPriceHistoryDto(h));
        return Ok(dtos);
    }

    [HttpGet("{id}/catalog-history")]
    public async Task<ActionResult<IEnumerable<SellPriceHistoryDto>>> GetCatalogHistory(int id)
    {
        var history = await _repository.GetSellPriceHistory(id);
        var dtos = history.Select(h => new SellPriceHistoryDto(h));
        return Ok(dtos);
    }
  }
}
