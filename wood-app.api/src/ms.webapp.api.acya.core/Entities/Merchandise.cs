using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Entities.Product;
using ms.webapp.api.acya.core.Interfaces;

namespace ms.webapp.api.acya.core.Entities
{
  public class Merchandise : IEntity, IAuditable
  {
    public int Id { get; set; }
    public string? PackageReference { get; set; }
    public string? Description { get; set; }

    /**
    * Is Invoicible : Marchandise Facturable
    */
    public bool IsInvoicible { get; set; } = true;

    /**
    * Allow Negtiv Stock : Autoriser stock Negatif
    */
    public bool AllowNegativStock { get; set; } = false;

    /**
     * A Merchandise is merged with another 
     */
    public bool IsMergedWith { get; set; }
    public int? IdMergedMerchandise { get; set; }
    public bool IsDeleted { get; set; }

    public int ArticleId { get; set; }
    public Article? Articles { get; set; }

    // Updated relationship
    public ICollection<DocumentMerchandise> DocumentMerchandises { get; set; } = new HashSet<DocumentMerchandise>();

    public ICollection<Document> Documents { get; set; } = new HashSet<Document>();

    //public int? QuantityMovementId { get; set; }
   

    public int UpdatedById { get; set; }
    public AppUser? AppUsers { get; set; }

    public Merchandise()
    {
    }

    public Merchandise(MerchandiseDto dto)
    {
      UpdateFromDto(dto);
    }

    public void UpdateFromDto(MerchandiseDto dto)
    {
      if (dto.id.HasValue && dto.id.Value > 0)
      {
        Id = (int)dto.id.Value;
      }
      PackageReference = dto.packagereference;
      Description = dto.description;
      IsInvoicible = dto.isinvoicible;
      AllowNegativStock = dto.allownegativstock;
      IsMergedWith = dto.ismergedwith;
      IdMergedMerchandise = dto.idmergedmerchandise;
      UpdatedById = dto.updatedbyid;
      IsDeleted = dto.isdeleted;

      if (dto.article != null)
      {
        ArticleId = dto.article.id ?? 0;
      }
      else
      {
        Articles = null;
      }
    }
  }
}

