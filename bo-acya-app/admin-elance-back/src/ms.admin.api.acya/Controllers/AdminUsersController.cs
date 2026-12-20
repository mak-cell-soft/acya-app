using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ms.admin.api.acya.common.Auth;
using ms.admin.api.acya.core.DTOs;
using ms.admin.api.acya.core.Entities;
using ms.admin.api.acya.infrastructure;
using ms.admin.api.acya.Services;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace ms.admin.api.acya.Controllers
{
    [ApiController]
    [Route("api/admin/users")]
    public class AdminUsersController : ControllerBase
    {
        private readonly MasterDbContext _context;

        public AdminUsersController(MasterDbContext context)
        {
            _context = context;
        }

        [HttpGet("assignable")]
        [Authorize(Policy = AdminPermissions.CrmRead)]
        public async Task<IActionResult> GetAssignableUsers(CancellationToken cancellationToken)
        {
            var users = await _context.SuperAdminUsers
                .AsNoTracking()
                .Where(u => u.IsActive)
                .OrderBy(u => u.FullName ?? u.Username)
                .Select(u => new
                {
                    u.Id,
                    u.Username,
                    DisplayName = !string.IsNullOrWhiteSpace(u.FullName) ? u.FullName : u.Username,
                    Role = string.IsNullOrWhiteSpace(u.Role) ? AdminRoles.SuperAdmin : u.Role
                })
                .ToListAsync(cancellationToken);

            return Ok(users);
        }

        [HttpGet]
        [Authorize(Policy = AdminPermissions.UsersManage)]
        public async Task<ActionResult<List<AdminUserDto>>> GetUsers(CancellationToken cancellationToken)
        {
            var users = await _context.SuperAdminUsers
                .AsNoTracking()
                .OrderBy(u => u.Id)
                .ToListAsync(cancellationToken);

            return Ok(users.Select(MapUser).ToList());
        }

        [HttpGet("roles")]
        [Authorize(Policy = AdminPermissions.UsersManage)]
        public IActionResult GetRoles()
        {
            var roles = AdminRoles.All.Select(r => new
            {
                Role = r,
                Permissions = AdminPermissions.GetPermissionsForRole(r)
            });
            return Ok(roles);
        }

        [HttpPost]
        [Authorize(Policy = AdminPermissions.UsersManage)]
        public async Task<ActionResult<AdminUserDto>> CreateUser(
            [FromBody] CreateAdminUserRequest request,
            CancellationToken cancellationToken)
        {
            var username = request.Username.Trim();
            if (!Regex.IsMatch(username, @"^[a-zA-Z0-9_\-\.@]+$"))
                return BadRequest(new { message = "Le nom d'utilisateur contient des caractères invalides." });

            if (!AdminRoles.IsValid(request.Role))
                return BadRequest(new { message = $"Rôle invalide. Rôles autorisés : {string.Join(", ", AdminRoles.All)}" });

            if (await _context.SuperAdminUsers.AnyAsync(u => u.Username.ToLower() == username.ToLower(), cancellationToken))
                return BadRequest(new { message = "Ce nom d'utilisateur existe déjà." });

            var now = DateTime.UtcNow;
            var user = new SuperAdminUser
            {
                Username = username,
                FullName = request.FullName?.Trim(),
                Email = request.Email?.Trim(),
                Role = AdminRoles.Normalize(request.Role),
                PasswordHash = PasswordHasher.HashPassword(request.Password),
                IsActive = request.IsActive,
                CreatedAt = now,
                UpdatedAt = now
            };

            _context.SuperAdminUsers.Add(user);
            _context.MasterAuditLogs.Add(new MasterAuditLog
            {
                Action = "ADMIN_USER_CREATED",
                Details = $"Collaborateur '{user.Username}' créé avec le rôle {user.Role}.",
                PerformedBy = User.Identity?.Name ?? "Admin",
                Timestamp = now
            });

            await _context.SaveChangesAsync(cancellationToken);
            return Ok(MapUser(user));
        }

        [HttpPut("{id:long}")]
        [Authorize(Policy = AdminPermissions.UsersManage)]
        public async Task<ActionResult<AdminUserDto>> UpdateUser(
            long id,
            [FromBody] UpdateAdminUserRequest request,
            CancellationToken cancellationToken)
        {
            var user = await _context.SuperAdminUsers.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
            if (user == null)
                return NotFound(new { message = "Collaborateur introuvable." });

            // Prevent removing or deactivating the last active SUPER_ADMIN
            var targetRole = !string.IsNullOrWhiteSpace(request.Role) ? AdminRoles.Normalize(request.Role) : user.Role;
            var targetActive = request.IsActive ?? user.IsActive;

            if (!string.IsNullOrWhiteSpace(request.Role) && !AdminRoles.IsValid(request.Role))
                return BadRequest(new { message = "Rôle invalide." });

            if (user.Role == AdminRoles.SuperAdmin && (targetRole != AdminRoles.SuperAdmin || !targetActive))
            {
                var otherSuperAdmins = await _context.SuperAdminUsers
                    .CountAsync(u => u.Id != id && u.IsActive && u.Role == AdminRoles.SuperAdmin, cancellationToken);
                if (otherSuperAdmins == 0)
                    return BadRequest(new { message = "Impossible de rétrograder ou désactiver le dernier SUPER_ADMIN actif." });
            }

            if (request.FullName != null) user.FullName = request.FullName.Trim();
            if (request.Email != null) user.Email = request.Email.Trim();
            user.Role = targetRole;
            user.IsActive = targetActive;
            user.UpdatedAt = DateTime.UtcNow;

            _context.MasterAuditLogs.Add(new MasterAuditLog
            {
                Action = "ADMIN_USER_UPDATED",
                Details = $"Collaborateur '{user.Username}' mis à jour (Rôle: {user.Role}, Actif: {user.IsActive}).",
                PerformedBy = User.Identity?.Name ?? "Admin",
                Timestamp = DateTime.UtcNow
            });

            await _context.SaveChangesAsync(cancellationToken);
            return Ok(MapUser(user));
        }

        [HttpPost("{id:long}/reset-password")]
        [Authorize(Policy = AdminPermissions.UsersManage)]
        public async Task<IActionResult> ResetPassword(
            long id,
            [FromBody] ResetAdminUserPasswordRequest request,
            CancellationToken cancellationToken)
        {
            var user = await _context.SuperAdminUsers.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
            if (user == null)
                return NotFound(new { message = "Collaborateur introuvable." });

            user.PasswordHash = PasswordHasher.HashPassword(request.NewPassword);
            user.UpdatedAt = DateTime.UtcNow;

            _context.MasterAuditLogs.Add(new MasterAuditLog
            {
                Action = "ADMIN_USER_PASSWORD_RESET",
                Details = $"Mot de passe réinitialisé pour '{user.Username}'.",
                PerformedBy = User.Identity?.Name ?? "Admin",
                Timestamp = DateTime.UtcNow
            });

            await _context.SaveChangesAsync(cancellationToken);
            return Ok(new { message = "Mot de passe réinitialisé avec succès." });
        }

        private static AdminUserDto MapUser(SuperAdminUser u)
        {
            var role = string.IsNullOrWhiteSpace(u.Role) ? AdminRoles.SuperAdmin : AdminRoles.Normalize(u.Role);
            return new AdminUserDto
            {
                Id = u.Id,
                Username = u.Username,
                FullName = u.FullName,
                Email = u.Email,
                Role = role,
                IsActive = u.IsActive,
                CreatedAt = u.CreatedAt,
                Permissions = AdminPermissions.GetPermissionsForRole(role)
            };
        }
    }
}
