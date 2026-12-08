namespace ms.webapp.api.acya.common
{
  /// <summary>
  /// Authoritative 3-state invoicing lifecycle for customer delivery notes (BL)
  /// introduced by the v0.48 unified allocation foundation (Phases C, D, E).
  /// </summary>
  public enum InvoicingStatus
  {
    NotInvoiced = 0,
    PartiallyInvoiced = 1,
    FullyInvoiced = 2
  }
}
