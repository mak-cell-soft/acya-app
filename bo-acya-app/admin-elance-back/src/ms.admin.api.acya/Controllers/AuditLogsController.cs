using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.admin.api.acya.common.Auth;
using ms.admin.api.acya.infrastructure;
using System.Linq;
using System.Threading.Tasks;

namespace ms.admin.api.acya.Controllers
{
    [ApiController]
    [Route("api/admin/[controller]")]
    [Authorize(Policy = AdminPermissions.AuditRead)]
    public class AuditLogsController : ControllerBase
    {
        private readonly MasterDbContext _context;

        public AuditLogsController(MasterDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetAuditLogs(
            [FromQuery] int limit = 100,
            [FromQuery] string? search = null,
            [FromQuery] long? tenantId = null,
            [FromQuery] string? action = null)
        {
            var cappedLimit = limit is < 1 or > 500 ? 150 : limit;
            var query = _context.MasterAuditLogs
                .AsNoTracking()
                .Include(l => l.Tenant)
                .AsQueryable();

            if (tenantId.HasValue)
            {
                query = query.Where(l => l.TenantId == tenantId.Value);
            }

            if (!string.IsNullOrWhiteSpace(action))
            {
                var act = action.Trim().ToLower();
                query = query.Where(l => l.Action.ToLower().Contains(act));
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim().ToLower();
                query = query.Where(l =>
                    l.Action.ToLower().Contains(term) ||
                    (l.Details != null && l.Details.ToLower().Contains(term)) ||
                    l.PerformedBy.ToLower().Contains(term) ||
                    (l.Tenant != null && l.Tenant.Name.ToLower().Contains(term)));
            }

            var logs = await query
                .OrderByDescending(l => l.Timestamp)
                .Take(cappedLimit)
                .Select(l => new {
                    l.Id,
                    l.TenantId,
                    TenantName = l.Tenant != null ? l.Tenant.Name : "System",
                    l.Action,
                    l.Details,
                    l.PerformedBy,
                    l.Timestamp
                })
                .ToListAsync();

            return Ok(logs);
        }
    }
}
