using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ms.webapp.api.acya.api.Interfaces;
using ms.webapp.api.acya.core.Entities.DTOs;
using System.Security.Claims;

namespace ms.webapp.api.acya.api.Controllers
{
    public class PaymentsController : BaseApiController
    {
        private readonly IPaymentService _paymentService;
        private readonly ILogger<PaymentsController> _logger;

        public PaymentsController(IPaymentService paymentService, ILogger<PaymentsController> logger)
        {
            _paymentService = paymentService;
            _logger = logger;
        }

        // Helper to get User ID (int) from token claims
        private int GetCurrentUserId()
        {
             // Standard claim for ID often "nameid" or custom "id" depending on TokenService
             var idClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value 
                           ?? User.FindFirst("id")?.Value
                           ?? User.FindFirst("nameid")?.Value;

             if (int.TryParse(idClaim, out int userId))
             {
                 return userId;
             }
             
             _logger.LogError("Failed to find user ID in claims. Available claims: {Claims}", 
                 string.Join(", ", User.Claims.Select(c => $"{c.Type}={c.Value}")));

             return 0; 
        }

        private bool IsAdminUser() => User.IsInRole("SuperAdmin") || User.IsInRole("Admin");

        [HttpGet("{id}")]
        public async Task<ActionResult<PaymentDto>> GetById(int id)
        {
            try
            {
                var payment = await _paymentService.GetByIdAsync(id);
                if (payment == null) return NotFound();
                if (!IsAdminUser() && string.Equals(payment.CounterpartType, "Supplier", StringComparison.OrdinalIgnoreCase))
                {
                    return Forbid();
                }
                return Ok(payment);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting payment {PaymentId}", id);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPost("search")]
        [Authorize(Policy = "RequireAdminRole")]
        public async Task<ActionResult<PagedResult<PaymentDto>>> Search([FromBody] PaymentSearchDto searchDto)
        {
            try
            {
                var result = await _paymentService.SearchAsync(searchDto);
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error searching payments");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("customer/{customerId}")]
        public async Task<ActionResult<IEnumerable<PaymentDto>>> GetByCustomer(int customerId)
        {
            try
            {
                var payments = await _paymentService.GetByCustomerIdAsync(customerId);
                return Ok(payments);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting payments for customer {CustomerId}", customerId);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("document/{documentId}")]
        public async Task<ActionResult<IEnumerable<PaymentDto>>> GetByDocument(int documentId)
        {
            try
            {
                var payments = await _paymentService.GetByDocumentIdAsync(documentId);
                return Ok(payments);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting payments for document {DocumentId}", documentId);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPost]
        public async Task<ActionResult<PaymentDto>> Create([FromBody] CreatePaymentDto createDto)
        {
            try
            {
                // var userId = GetCurrentUserId();
                // if (userId == 0) return Unauthorized("Invalid User ID in token");

                var userId = createDto.updatedbyid;

                var payment = await _paymentService.CreateAsync(createDto, userId);
                return CreatedAtAction(nameof(GetById), new { id = payment.PaymentId }, payment);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating payment");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<PaymentDto>> Update(int id, [FromBody] UpdatePaymentDto updateDto)
        {
            if (id != updateDto.PaymentId) return BadRequest("ID mismatch");

            try
            {
                var userId = GetCurrentUserId();
                 if (userId == 0) return Unauthorized("Invalid User ID in token");

                var payment = await _paymentService.UpdateAsync(updateDto, userId);
                return Ok(payment);
            }
            catch (KeyNotFoundException)
            {
                return NotFound();
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating payment {PaymentId}", id);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpDelete("{id}")]
        public async Task<ActionResult<bool>> Delete(int id)
        {
            try
            {
                var userId = GetCurrentUserId();
                 if (userId == 0) return Unauthorized("Invalid User ID in token");

                var result = await _paymentService.DeleteAsync(id, userId);
                if (!result) return NotFound();

                return Ok(result);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error deleting payment {PaymentId}", id);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("supplier/{supplierId}")]
        [Authorize(Policy = "RequireAdminRole")]
        public async Task<ActionResult<IEnumerable<PaymentDto>>> GetBySupplier(int supplierId)
        {
            try
            {
                var payments = await _paymentService.GetBySupplierIdAsync(supplierId);
                return Ok(payments);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting payments for supplier {SupplierId}", supplierId);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("supplier/{supplierId}/traites")]
        [Authorize(Policy = "RequireAdminRole")]
        public async Task<ActionResult<IEnumerable<PaymentDto>>> GetTraitesBySupplier(int supplierId)
        {
            try
            {
                var payments = await _paymentService.GetTraitesBySupplierIdAsync(supplierId);
                return Ok(payments);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting traites for supplier {SupplierId}", supplierId);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("echeances")]
        public async Task<ActionResult<IEnumerable<SupplierEcheanceDto>>> GetEcheances([FromQuery] DateTime? fromDate, [FromQuery] DateTime? toDate, [FromQuery] string? side = "purchase")
        {
            try
            {
                if (!IsAdminUser() && !string.Equals(side, "sale", StringComparison.OrdinalIgnoreCase))
                {
                    return Forbid();
                }

                var start = fromDate ?? DateTime.Today;
                var end = toDate ?? DateTime.Today.AddDays(120);
                var result = await _paymentService.GetEcheancesAsync(start, end, side);
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting echeances");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPatch("instruments/{instrumentId}/mark-paid")]
        public async Task<ActionResult> MarkTraitePaid(int instrumentId, [FromBody] MarkTraitePaidDto markPaidDto)
        {
            try
            {
                var result = await _paymentService.MarkTraiteAsPaidAsync(instrumentId, markPaidDto);
                if (!result) return NotFound();
                return NoContent();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error marking traite {InstrumentId} as paid", instrumentId);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("dashboard")]
        public async Task<ActionResult<IEnumerable<DashboardPaymentDto>>> GetDashboardPayments(
            [FromQuery] string? date, 
            [FromQuery] int? appuserid, 
            [FromQuery] string? documentSide, 
            [FromQuery] bool? monthOnly = false,
            [FromQuery] bool? allSites = false,
            [FromQuery] string? fromDate = null,
            [FromQuery] string? toDate = null)
        {
            try
            {
                if (!IsAdminUser() &&
                    (!string.Equals(documentSide, "customer", StringComparison.OrdinalIgnoreCase) || (allSites ?? false)))
                {
                    return Forbid();
                }

                DateTime parsedDate = DateTime.Today;
                if (!string.IsNullOrWhiteSpace(date) && !DateTime.TryParse(date, out parsedDate))
                {
                    return BadRequest("Invalid date format. Expected format: YYYY-MM-DD");
                }

                DateTime? parsedFromDate = null;
                DateTime? parsedToDate = null;
                if (!string.IsNullOrWhiteSpace(fromDate) && DateTime.TryParse(fromDate, out DateTime fd))
                {
                    parsedFromDate = fd;
                }
                if (!string.IsNullOrWhiteSpace(toDate) && DateTime.TryParse(toDate, out DateTime td))
                {
                    parsedToDate = td;
                }

                var userId = appuserid ?? GetCurrentUserId();
                if (userId == 0 && !(allSites ?? false)) return Unauthorized("Invalid User ID");

                var payments = await _paymentService.GetDashboardPaymentsAsync(parsedDate, userId, documentSide, monthOnly ?? false, allSites ?? false, parsedFromDate, parsedToDate);
                return Ok(payments);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting dashboard payments for date {Date}", date);
                return StatusCode(500, "Internal server error");
            }
        }

        /// <summary>
        /// Links an existing payment (originally tied to a delivery note) to the newly created invoice.
        /// Called after delivery-note → invoice conversion when isService === false.
        /// Simply updates DocumentId on the payment row to reference the invoice instead of the delivery note.
        /// </summary>
        [HttpPatch("{paymentId}/link-invoice/{invoiceId}")]
        public async Task<ActionResult> LinkToInvoice(int paymentId, int invoiceId)
        {
            try
            {
                var result = await _paymentService.LinkPaymentToInvoiceAsync(paymentId, invoiceId);
                if (!result)
                {
                    _logger.LogWarning("LinkToInvoice: payment {PaymentId} not found or already deleted.", paymentId);
                    return NotFound($"Payment {paymentId} not found.");
                }

                _logger.LogInformation("Payment {PaymentId} successfully linked to invoice {InvoiceId}.", paymentId, invoiceId);
                return NoContent();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error linking payment {PaymentId} to invoice {InvoiceId}", paymentId, invoiceId);
                return StatusCode(500, "Internal server error");
            }
        }
        [HttpGet("recouvrement/{customerId}")]
        public async Task<ActionResult<CustomerRecouvrementDto>> GetCustomerRecouvrement(int customerId)
        {
            try
            {
                var result = await _paymentService.GetCustomerRecouvrementAsync(customerId);
                return Ok(result);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting customer recouvrement for customer {CustomerId}", customerId);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPost("recouvrement")]
        public async Task<ActionResult<PaymentDto>> CreateRecouvrement([FromBody] CreateRecouvrementDto createDto)
        {
            try
            {
                var userId = createDto.UpdatedByUserId;
                if (userId == 0)
                {
                    userId = GetCurrentUserId();
                    if (userId == 0) return Unauthorized("Invalid User ID");
                }

                var payment = await _paymentService.CreateRecouvrementPaymentAsync(createDto, userId);
                return CreatedAtAction(nameof(GetById), new { id = payment.PaymentId }, payment);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating recouvrement payment");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("generate-reference")]
        public async Task<ActionResult<string>> GenerateReference()
        {
            try
            {
                var newRef = await _paymentService.GeneratePaymentReferenceAsync();
                return Ok(new { reference = newRef });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error generating payment reference");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("instruments")]
        public async Task<ActionResult<IEnumerable<PaymentInstrumentExtendedDto>>> GetInstruments([FromQuery] bool? isPaidOrVersed = null)
        {
            try
            {
                var instruments = await _paymentService.GetInstrumentsAsync(isPaidOrVersed);
                return Ok(instruments);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting payment instruments");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("bordereau/next-reference")]
        public async Task<ActionResult<object>> GetNextBordereauReference()
        {
            try
            {
                var reference = await _paymentService.GetNextBordereauReferenceAsync();
                return Ok(new { reference });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting next bordereau reference");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPost("bordereau")]
        public async Task<ActionResult<object>> CreateBordereau([FromBody] CreateBordereauDto createDto)
        {
            try
            {
                if (!createDto.CreatedByUserId.HasValue)
                {
                    createDto.CreatedByUserId = GetCurrentUserId();
                }

                var reference = await _paymentService.CreateBordereauAsync(createDto);
                return Ok(new { reference });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating bordereau");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("bordereaux/pending")]
        public async Task<ActionResult<IEnumerable<ms.webapp.api.acya.core.Entities.DTOs.PendingBordereauDto>>> GetPendingBordereaux()
        {
            try
            {
                var bordereaux = await _paymentService.GetPendingBordereauxAsync();
                return Ok(bordereaux);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting pending bordereaux");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpDelete("bordereaux/{reference}/instruments/{instrumentId}")]
        public async Task<IActionResult> RemoveInstrumentFromBordereau(string reference, int instrumentId)
        {
            try
            {
                await _paymentService.RemoveInstrumentFromBordereauAsync(reference, instrumentId);
                return NoContent();
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error removing instrument from bordereau {Reference}", reference);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPost("bordereaux/{reference}/validate")]
        public async Task<IActionResult> ValidateBordereau(string reference)
        {
            try
            {
                await _paymentService.ValidateBordereauAsync(reference);
                return Ok(new { message = "Bordereau validated successfully" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error validating bordereau {Reference}", reference);
                return StatusCode(500, "Internal server error");
            }
        }
        [HttpGet("traites/pending-clearance")]
        public async Task<ActionResult<IEnumerable<ms.webapp.api.acya.core.Entities.DTOs.PendingTraiteToClearDto>>> GetPendingTraitesToClear()
        {
            try
            {
                var traites = await _paymentService.GetPendingTraitesToClearAsync();
                return Ok(traites);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting pending traites for clearance");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPost("traites/{instrumentId}/clear")]
        public async Task<IActionResult> ClearTraite(int instrumentId)
        {
            try
            {
                await _paymentService.ClearTraiteAsync(instrumentId);
                return Ok(new { message = "Traite cleared successfully" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error clearing traite {InstrumentId}", instrumentId);
                return StatusCode(500, "Internal server error");
            }
        }
        [HttpPost("instruments/disburse")]
        public async Task<IActionResult> DisburseSupplierInstrument([FromBody] DisburseSupplierInstrumentsDto dto)
        {
            try
            {
                var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                if (!string.IsNullOrEmpty(userId))
                {
                    dto.CreatedByUserId = int.Parse(userId);
                }

                var disbursementRef = await _paymentService.DisburseSupplierInstrumentsAsync(dto);
                return Ok(new { success = true, reference = disbursementRef });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { error = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { error = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error disbursing supplier instruments.");
                return StatusCode(500, new { error = "An internal error occurred." });
            }
        }
        [HttpPost("instruments/deliver")]
        public async Task<IActionResult> DeliverSupplierInstruments([FromBody] DeliverSupplierInstrumentsDto dto)
        {
            try
            {
                var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                if (!string.IsNullOrEmpty(userId))
                {
                    dto.CreatedByUserId = int.Parse(userId);
                }

                await _paymentService.DeliverSupplierInstrumentsAsync(dto);
                return Ok(new { success = true });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { error = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error delivering supplier instruments.");
                return StatusCode(500, new { error = "An internal error occurred." });
            }
        }

        [HttpPost("{id}/reject")]
        public async Task<IActionResult> RejectPayment(int id, [FromBody] RejectPaymentDto dto)
        {
            try
            {
                int userId = GetCurrentUserId();
                bool result = await _paymentService.RejectPaymentAsync(id, dto, userId);
                if (!result) return NotFound(new { error = "Payment not found." });
                return Ok(new { success = true, message = "Paiement marqué comme impayé/rejeté avec succès." });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { error = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error rejecting payment {PaymentId}", id);
                return StatusCode(500, new { error = "Une erreur est survenue lors du rejet : " + ex.Message });
            }
        }
    }
}
