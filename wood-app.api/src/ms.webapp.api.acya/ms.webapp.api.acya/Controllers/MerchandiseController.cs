using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ms.webapp.api.acya.api.Controllers;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.infrastructure.Repositories;
using ms.webapp.api.acya.common;

namespace ms.webapp.api.acya.api.Controllers
{
  public class MerchandiseController : BaseApiController
  {
    private const int MaxBulkMerchandiseIds = 500;
    private readonly MerchandiseRepository _repository;
    private readonly ArticleRepository _articleRepository;
    public MerchandiseController(MerchandiseRepository repository, ArticleRepository articleRepository)
    {
      _repository = repository;
      _articleRepository = articleRepository;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<MerchandiseDto>>> GetAll()
    {
      var result = await _repository.GetAllAsync();
      return Ok(result);
    }

    [HttpGet("settings")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<ActionResult<PagedMerchandiseSettingsDto>> GetPagedForSettings([FromQuery] MerchandiseSettingsQueryDto query)
    {
      var result = await _repository.GetPagedForSettingsAsync(query ?? new MerchandiseSettingsQueryDto());
      return Ok(result);
    }

    [HttpPatch("{id:int}/flags")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<ActionResult<MerchandiseSettingsItemDto>> UpdateFlags(int id, [FromBody] UpdateMerchandiseFlagsDto? dto)
    {
      if (id <= 0)
      {
        return BadRequest(new { message = "Identifiant de marchandise invalide." });
      }

      if (dto == null || (!dto.IsInvoicible.HasValue && !dto.AllowNegativStock.HasValue))
      {
        return BadRequest(new { message = "Au moins un paramètre (isInvoicible ou allowNegativStock) doit être fourni." });
      }

      if (!TryGetAuthenticatedUserId(out var updatedById))
      {
        return Unauthorized(new { message = "Utilisateur authentifié introuvable dans le jeton." });
      }

      var (item, status) = await _repository.UpdateFlagsAsync(id, dto, updatedById);

      return status switch
      {
        MerchandiseFlagUpdateStatus.NotFound => NotFound(new { message = $"Marchandise #{id} introuvable." }),
        MerchandiseFlagUpdateStatus.ServiceArticleRestricted => BadRequest(new { message = "Les articles de type Service doivent rester facturables et autoriser le stock négatif." }),
        _ => Ok(item)
      };
    }

    [HttpPatch("bulk-flags")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<ActionResult<BulkUpdateMerchandiseFlagsResultDto>> BulkUpdateFlags([FromBody] BulkUpdateMerchandiseFlagsDto? dto)
    {
      if (dto == null || dto.MerchandiseIds == null || dto.MerchandiseIds.Count == 0)
      {
        return BadRequest(new { message = "Veuillez sélectionner au moins une marchandise." });
      }

      if (dto.MerchandiseIds.Count > MaxBulkMerchandiseIds)
      {
        return BadRequest(new { message = $"Le nombre maximal de marchandises par mise à jour groupée est limité à {MaxBulkMerchandiseIds}." });
      }

      if (!dto.IsInvoicible.HasValue && !dto.AllowNegativStock.HasValue)
      {
        return BadRequest(new { message = "Au moins un paramètre (isInvoicible ou allowNegativStock) doit être fourni." });
      }

      if (!TryGetAuthenticatedUserId(out var updatedById))
      {
        return Unauthorized(new { message = "Utilisateur authentifié introuvable dans le jeton." });
      }

      var result = await _repository.BulkUpdateFlagsAsync(dto, updatedById);
      return Ok(result);
    }

    private bool TryGetAuthenticatedUserId(out int userId)
    {
      userId = 0;
      var claimValue = User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
      return !string.IsNullOrWhiteSpace(claimValue) && int.TryParse(claimValue, out userId) && userId > 0;
    }

    [HttpGet("getref/{_id}")]
    public async Task<ActionResult<string>> GenerateReferenceForMerchandise(int _id)
    {
      string _y = DateTime.Now.ToString("yy");
      string _m = DateTime.Now.ToString("MM");
      var _mArticle = await _articleRepository.GetById(_id);
      string? intermediate = _y + _m; // Concat 2 digit year and 2 digit month
      string? reference = "";

      if (_mArticle != null)
      {
        if (_mArticle.IsWood) // Reference is like BR-2502-38115-1
        {
          string category = _mArticle.FirstChildren?.Reference ?? "";
          string thicknessWidth = $"{_mArticle.Thicknesses?.Name}{_mArticle.Widths?.Name}";
          
          string searchPrefix = Helpers.GenerateMerchandiseReference(category, thicknessWidth, null);
          searchPrefix = searchPrefix.Substring(0, searchPrefix.LastIndexOf('-')); 
          
          var lastRef = await _repository.GetLastReferenceByArticle(searchPrefix);
          reference = Helpers.GenerateMerchandiseReference(category, thicknessWidth, lastRef);
        }
        else // Example Reference is like STR-2502-1
        {
          string category = _mArticle.FirstChildren?.Reference ?? "";
          
          string searchPrefix = Helpers.GenerateMerchandiseReference(category, "", null);
          searchPrefix = searchPrefix.Substring(0, searchPrefix.LastIndexOf('-')); 
          
          var lastRef = await _repository.GetLastReferenceByArticle(searchPrefix);
          reference = Helpers.GenerateMerchandiseReference(category, "", lastRef);
        }

        return reference;
      }
      else
      {
        return intermediate + "-";
      }
    }
  }
}
