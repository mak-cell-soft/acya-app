namespace ms.webapp.api.acya.core.Entities.DTOs
{
  public static class PaymentStatusCodes
  {
    public const string Unpaid = "UNPAID";
    public const string PartiallyPaid = "PARTIALLY_PAID";
    public const string Paid = "PAID";
  }

  public static class PaymentSourceCodes
  {
    public const string Direct = "DIRECT";
    public const string Invoice = "INVOICE";
    public const string GroupedInvoice = "GROUPED_INVOICE";
  }

  public class LinkedInvoicePaymentDto
  {
    public int id { get; set; }
    public string docnumber { get; set; } = string.Empty;
    public int? counterpart_id { get; set; }
    public string? counterpart_name { get; set; }
    public bool is_grouped { get; set; }
    public int linked_bl_count { get; set; }
    public double net_payable { get; set; }
    public double total_paid { get; set; }
    public double total_credit_notes { get; set; }
    public double remaining_balance { get; set; }
    public string payment_status { get; set; } = PaymentStatusCodes.Unpaid;
  }

  public class DocumentPaymentSummaryDto
  {
    public string payment_status { get; set; } = PaymentStatusCodes.Unpaid;
    public string payment_source { get; set; } = PaymentSourceCodes.Direct;
    public double effective_paid { get; set; }
    public double effective_remaining { get; set; }
    public double direct_paid { get; set; }
    public double bounced_amount { get; set; }
    public int payment_count { get; set; }
    public LinkedInvoicePaymentDto? linked_invoice { get; set; }
  }
}
