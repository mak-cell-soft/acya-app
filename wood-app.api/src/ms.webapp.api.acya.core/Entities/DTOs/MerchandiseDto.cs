using ms.webapp.api.acya.common;

namespace ms.webapp.api.acya.core.Entities.DTOs
{
  public class MerchandiseDto
  {
    public int? id { get; set; }
    public string? packagereference { get; set; }
    public string? description { get; set; }
    public DateTime? creationdate { get; set; }
    public DateTime? updatedate { get; set; }
    public int updatedbyid { get; set; }
    public bool ismergedwith { get; set; }
    public int? idmergedmerchandise { get; set; }
    public bool isdeleted { get; set; }

    /**
     * Inititial quantity will be stored separately
     */
    public double quantity { get; set; }

    // §5.5 — Reliquats : quantité effectivement livrée (0 par défaut = rien livré)
    public double quantity_delivered { get; set; }

    // §5.5 — Reliquats : quantité restante à livrer (calculée : quantity - quantity_delivered)
    public double quantity_remaining { get; set; }
    public double stock_quantity { get; set; }

    /**
     * Cost Values
     * The Following are All Needed Prices
     */

    /**
     * Unit Price : Prix Unitaire HT
     */
    public double unit_price_ht { get; set; }

    /**
    * Cost Price HT without Discount
    */
    public double cost_ht { get; set; }

    /**
    * % Discount
    */
    public double discount_percentage { get; set; }

    /**
    *  Net Price HT : Prix Net HT 
    *  (Avec la remise si existe)
    */
    public double cost_net_ht { get; set; }

    /**
    * Discount Value : Valeur de la remise 
    * (si existe)
    */
    public double cost_discount_value { get; set; }

    /**
    * TVA Value : Valeur de la TVA
    */
    public double tva_value { get; set; }

    /**
    * Prix TTC : Net TTC
    */
    public double cost_ttc { get; set; }
    
    /**
     * Is Invoicible : Marchandise Facturable
     */
    public bool isinvoicible { get; set; } = true;

    /**
     * Allow Negtiv Stock : Autoriser stock Negatif
     */
    public bool allownegativstock { get; set; }
    public ArticleDto? article { get; set; }
    public int? documentid { get; set; }
    public ListOflengthDto[]? lisoflengths { get; set; }

    public LineType line_type { get; set; } = LineType.Merchandise;
    public int? transporter_id { get; set; }
    public string? transporter_name { get; set; }
    public int? document_merchandise_id { get; set; }
    public decimal quantity_invoiced { get; set; }
    public decimal quantity_remaining_to_invoice { get; set; }

    public MerchandiseDto() { }
    public MerchandiseDto(Merchandise entity)
    {
      id = entity.Id;
      packagereference = entity.PackageReference;
      description = entity.Description;
      isinvoicible = entity.IsInvoicible;
      allownegativstock = entity.AllowNegativStock;
      ismergedwith = entity.IsMergedWith;
      idmergedmerchandise = entity.IdMergedMerchandise;
      isdeleted = entity.IsDeleted;
      line_type = LineType.Merchandise;
      
      if(entity.Articles != null)
      {
        if (article == null)
        {
          article = new ArticleDto();
        }
        article.UpdateFromEntity(entity.Articles);
        cost_ht = entity.Articles.LastPurchasePriceTTC > 0 ? entity.Articles.LastPurchasePriceTTC : 0;
        unit_price_ht = entity.Articles.SellPriceHT ?? 0;
      }
      else
      {
        article = null;
      }
    }

    public MerchandiseDto(DocumentMerchandise line)
    {
      if (line.Merchandise != null)
      {
          id = line.Merchandise.Id;
          packagereference = line.Merchandise.PackageReference;
          description = line.Merchandise.Description;
          isinvoicible = line.Merchandise.IsInvoicible;
          allownegativstock = line.Merchandise.AllowNegativStock;
          ismergedwith = line.Merchandise.IsMergedWith;
          idmergedmerchandise = line.Merchandise.IdMergedMerchandise;
          isdeleted = line.Merchandise.IsDeleted;
          
          if (line.Merchandise.Articles != null)
          {
              article = new ArticleDto();
              article.UpdateFromEntity(line.Merchandise.Articles);
          }
      }

      documentid = line.DocumentId;
      document_merchandise_id = line.Id;
      quantity_invoiced = line.QuantityInvoiced;
      quantity_remaining_to_invoice = line.QuantityRemainingToInvoice;
      line_type = line.Type;
      transporter_id = line.TransporterId;
      transporter_name = line.Transporter?.FullName;
      if (line.Type == LineType.TransportFee && string.IsNullOrEmpty(description))
      {
          description = line.Description ?? "Frais de transport";
      }
      
      // Populate quantity fields from DocumentMerchandise
      quantity = line.Quantity;
      quantity_delivered = line.QuantityDelivered;
      quantity_remaining = line.QuantityRemaining;

      // Populate pricing fields from DocumentMerchandise
      unit_price_ht = line.UnitPriceHT;
      cost_ht = line.CostHT;
      discount_percentage = line.DiscountPercentage;
      cost_net_ht = line.CostNetHT;
      cost_discount_value = line.CostDiscountValue;
      // NOTE: Fallback to (CostTTC - CostNetHT) if stored TvaValue is 0 for legacy records
      tva_value = line.TvaValue > 0 ? line.TvaValue : (line.CostTTC > line.CostNetHT ? Math.Round(line.CostTTC - line.CostNetHT, 3) : 0);
      cost_ttc = line.CostTTC;
    }
  }

  public class MerchandiseSettingsQueryDto
  {
    public string? Search { get; set; }
    public int? CategoryId { get; set; }
    public bool? IsWood { get; set; }
    public bool? IsInvoicible { get; set; }
    public bool? AllowNegativStock { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
  }

  public class MerchandiseSettingsSummaryDto
  {
    public int Total { get; set; }
    public int InvoicibleCount { get; set; }
    public int NonInvoicibleCount { get; set; }
    public int NegativeStockAllowedCount { get; set; }
  }

  public class MerchandiseSettingsItemDto
  {
    public int Id { get; set; }
    public string PackageReference { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int ArticleId { get; set; }
    public string ArticleReference { get; set; } = string.Empty;
    public string? ArticleDescription { get; set; }
    public string? Unit { get; set; }
    public int CategoryId { get; set; }
    public string CategoryName { get; set; } = string.Empty;
    public bool IsWood { get; set; }
    public ArticleType ArticleType { get; set; }
    public bool IsService { get; set; }
    public bool IsInvoicible { get; set; }
    public bool AllowNegativStock { get; set; }
    public double TotalStockQuantity { get; set; }
    public int UpdatedById { get; set; }
  }

  public class PagedMerchandiseSettingsDto
  {
    public List<MerchandiseSettingsItemDto> Items { get; set; } = new();
    public int TotalCount { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
    public MerchandiseSettingsSummaryDto Summary { get; set; } = new();
  }

  public class UpdateMerchandiseFlagsDto
  {
    public bool? IsInvoicible { get; set; }
    public bool? AllowNegativStock { get; set; }
  }

  public class BulkUpdateMerchandiseFlagsDto
  {
    public List<int> MerchandiseIds { get; set; } = new();
    public bool? IsInvoicible { get; set; }
    public bool? AllowNegativStock { get; set; }
  }

  public class BulkUpdateMerchandiseFlagsResultDto
  {
    public int UpdatedCount { get; set; }
    public int SkippedServiceCount { get; set; }
    public int NotFoundCount { get; set; }
  }
}
