using System.Text.Json;
using System.Text.Json.Serialization;
using ms.webapp.api.acya.common;

namespace ms.webapp.api.acya.core.Entities.DTOs
{
  public class StockTransferDto
  {
    public int originSiteId { get; set; }
    public int destinationSiteId { get; set; }
    public int transporterId { get; set; }
    public MerchandiseDto[]? merchandisesItems { get; set; } = Array.Empty<MerchandiseDto>();
    public DateTime transferDate { get; set; }
    public string? reference { get; set; }
    public string? notes { get; set; }
    public int updatedById { get; set; }

    // For Transfer Confirmation
    public TransferStatus status { get; set; } = TransferStatus.Pending;
    public int? confirmedById { get; set; }
    public DateTime? confirmationDate { get; set; }
    public string? rejectionReason { get; set; }
  }

  public class StockTransferInfoDto
  {
    public int Id { get; set; }
    public string DocSortie { get; set; } = string.Empty;
    public string DocReception { get; set; } = string.Empty;
    public string Origine { get; set; } = string.Empty;
    public string Destination { get; set; } = string.Empty;
    public string? OriginGov { get; set; }
    public string? OriginAddress { get; set; }
    public string? DestinationGov { get; set; }
    public string? DestinationAddress { get; set; }
    public int OriginSiteId { get; set; }
    public int DestinationSiteId { get; set; }
    public int ItemsCount { get; set; }
    public DateTime TransferDate { get; set; }
    public string Transporter { get; set; } = string.Empty;
    public string RefPaquet { get; set; } = string.Empty;
    public TransferStatus Status { get; set; }
    public string? ConfirmationCode { get; set; }
    public string? VehicleSerialNumber { get; set; }
    public string? Notes { get; set; }
    public string? Reference { get; set; }
    public int RevisionNumber { get; set; } = 1;
    public DateTime? UpdateDate { get; set; }
    public string? RejectionReason { get; set; }
  }

  public class StockTransferFilterDto
  {
    public int? SiteId { get; set; }
    public string? Reference { get; set; }
    public TransferStatus? Status { get; set; }
    public DateTime? FromDate { get; set; }
    public DateTime? ToDate { get; set; }
    public bool OlderPendingOnly { get; set; } = false;
    public int OlderThanDays { get; set; } = 30;
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
  }

  public class PagedStockTransfersDto
  {
    public IEnumerable<StockTransferInfoDto> Items { get; set; } = Enumerable.Empty<StockTransferInfoDto>();
    public int TotalCount { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
    public int TotalPages { get; set; }
    public int HistoricalPendingCount { get; set; }
  }

  public class StockTransferDetailsDto
  {
    public int Id { get; set; }
    public string? DocSortie { get; set; }
    public string? DocReception { get; set; }
    public string? Origine { get; set; }
    public string? Destination { get; set; }
    public string? OriginGov { get; set; }
    public string? OriginAddress { get; set; }
    public string? DestinationGov { get; set; }
    public string? DestinationAddress { get; set; }
    public int OriginSiteId { get; set; }
    public int DestinationSiteId { get; set; }
    public DateTime TransferDate { get; set; }
    public string? Transporter { get; set; }
    public string? RefPaquet { get; set; }
    public int ArticleId { get; set; }
    public int MerchandiseId { get; set; }
    public string? RefMerchandise { get; set; }
    public string? Description { get; set; }
    public string? CategoryName { get; set; }
    public string? SubCategoryName { get; set; }
    public string? Thickness { get; set; }
    public string? Width { get; set; }
    public double Quantity { get; set; }
    public string? Unit { get; set; }
    public bool IsWood { get; set; }
    public double? TotalWeight { get; set; }
    public string? ConfirmationCode { get; set; }
    public string? VehicleSerialNumber { get; set; }
    public string? Notes { get; set; }
    public string? Reference { get; set; }
    public int RevisionNumber { get; set; } = 1;
    public DateTime? UpdateDate { get; set; }
    public string? RejectionReason { get; set; }
    public IEnumerable<ListOflengthDto>? ExitDocLengths { get; set; }
  }

  public class UpdateTransferRequest
  {
    public MerchandiseDto[]? MerchandisesItems { get; set; }
    public string? Notes { get; set; }
    public DateTime? TransferDate { get; set; }
    public int? TransporterId { get; set; }
    public int? VehicleId { get; set; }
    public string? VehicleSerialNumber { get; set; }
    public int? OriginSiteId { get; set; }
    public int? DestinationSiteId { get; set; }
    public int? UpdatedByUserId { get; set; }
  }

  public class NotificationDto
  {
    public string? NotificationType { get; set; } // e.g., "TransferCreated", "StockAlert"

    [JsonIgnore] // Don't include in serialized content
    public string? TargetGroup { get; set; } // Matches PendingNotification.TargetGroup

    // Common notification properties
    public int TransferId { get; set; } // For transfer notifications
    public string? Reference { get; set; }
    public string? OriginSite { get; set; }
    public int ItemsCount { get; set; }
    public DateTime? TransferDate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string? ConfirmationCode { get; set; }

    // Additional flexible data
    public object? AdditionalData { get; set; }

    // For serialization
    public string Serialize()
    {
      return JsonSerializer.Serialize(this);
    }

    public static NotificationDto? Deserialize(string json)
    {
      return JsonSerializer.Deserialize<NotificationDto>(json);
    }
  }

  public class PendingTransferNotificationDto
  {
    // Backwards-compatible PendingNotification fields
    public int Id { get; set; }
    public string? Content { get; set; }
    public string? TargetGroup { get; set; }
    public TransferStatus Status { get; set; }
    public int RetryCount { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LastAttemptAt { get; set; }
    public DateTime? DeliveredAt { get; set; }
    public string? ErrorMessage { get; set; }

    // Enriched authoritative transfer fields from tbl_stock_transfer
    public int TransferId { get; set; }
    public string TransferRef { get; set; } = string.Empty;
    public string OriginSite { get; set; } = string.Empty;
    public DateTime? TransferDate { get; set; }
    public int ItemsCount { get; set; }
    public TransferStatus TransferStatus { get; set; }
    public string ExitDocNumber { get; set; } = string.Empty;
    public string ReceiptDocNumber { get; set; } = string.Empty;
    public int DestinationSiteId { get; set; }
  }
}
