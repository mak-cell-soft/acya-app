using System;
using System.Collections.Generic;

namespace ms.webapp.api.acya.core.Entities.DTOs
{
    public class CaisseMovementDto
    {
        public int Id { get; set; }
        public int? SalesSiteId { get; set; }
        public string? SalesSiteName { get; set; }
        public Guid? TransferGroupId { get; set; }
        public DateTime MovementDate { get; set; }
        public string Type { get; set; } = "ENTREE";
        public string Reason { get; set; } = "ENCAISSEMENT";
        public decimal Amount { get; set; }
        public string? Reference { get; set; }
        public string? Notes { get; set; }
        public int? BankDepositId { get; set; }
        public int? PaymentId { get; set; }   // null = mouvement manuel
        public string? IdempotencyKey { get; set; }
        public string Status { get; set; } = "ACTIVE";
        public int? ReversalOfMovementId { get; set; }
        public DateTime? ReversedAt { get; set; }
        public int? ReversedByUserId { get; set; }
        public string? ReversalReason { get; set; }
        public int? CreatedByUserId { get; set; }
        public string? CreatedByUserName { get; set; }
        public DateTime? CreatedAt { get; set; }
    }

    public class CaisseExpenseItemDto
    {
        public int Id { get; set; }
        public int SalesSiteId { get; set; }
        public DateTime MovementDate { get; set; }
        public decimal Amount { get; set; }
        public string Description { get; set; } = string.Empty;
        public string? Reference { get; set; }
        public string Status { get; set; } = "ACTIVE";
        public int? CreatedByUserId { get; set; }
        public string? CreatedByUserName { get; set; }
        public DateTime? ReversedAt { get; set; }
        public string? ReversalReason { get; set; }
    }

    public class CaisseDailyExpenseTotalDto
    {
        public string Date { get; set; } = string.Empty;
        public decimal ActiveTotal { get; set; }
        public int ActiveCount { get; set; }
        public int ReversedCount { get; set; }
    }

    public class CaisseExpenseHistoryResponseDto
    {
        public int SalesSiteId { get; set; }
        public string FromDate { get; set; } = string.Empty;
        public string ToDate { get; set; } = string.Empty;
        public int Page { get; set; }
        public int PageSize { get; set; }
        public int TotalCount { get; set; }
        public decimal PeriodActiveTotal { get; set; }
        public List<CaisseDailyExpenseTotalDto> DailyTotals { get; set; } = new();
        public List<CaisseExpenseItemDto> Items { get; set; } = new();
    }

    public class ReverseCaisseMovementDto
    {
        public string Reason { get; set; } = string.Empty;
    }

    public class CaisseBalanceDto
    {
        public int SalesSiteId { get; set; }
        public string? SalesSiteName { get; set; }
        public decimal TotalEntrees { get; set; }
        public decimal TotalSorties { get; set; }
        public decimal CurrentBalance { get; set; }
        public DateTime? LastMovementDate { get; set; }
    }

    public class CreateCaisseMovementDto
    {
        public int SalesSiteId { get; set; }
        public string Type { get; set; } = "ENTREE";
        public string Reason { get; set; } = "ENCAISSEMENT";
        public decimal Amount { get; set; }
        public string? Reference { get; set; }
        public string? Notes { get; set; }
        public int? CreatedByUserId { get; set; }
        public string? IdempotencyKey { get; set; }
    }
}
