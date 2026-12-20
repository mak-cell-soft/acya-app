using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ms.admin.api.acya.core.DTOs
{
    public class AdminUserDto
    {
        public long Id { get; set; }
        public string Username { get; set; } = string.Empty;
        public string? FullName { get; set; }
        public string? Email { get; set; }
        public string Role { get; set; } = "SUPER_ADMIN";
        public bool IsActive { get; set; }
        public DateTime CreatedAt { get; set; }
        public IReadOnlyList<string> Permissions { get; set; } = Array.Empty<string>();
    }

    public class CreateAdminUserRequest
    {
        [Required, MinLength(3), MaxLength(100)]
        public string Username { get; set; } = string.Empty;
        [MaxLength(150)]
        public string? FullName { get; set; }
        [MaxLength(255)]
        public string? Email { get; set; }
        [Required, MaxLength(50)]
        public string Role { get; set; } = "SALES";
        [Required, MinLength(8), MaxLength(128)]
        public string Password { get; set; } = string.Empty;
        public bool IsActive { get; set; } = true;
    }

    public class UpdateAdminUserRequest
    {
        [MaxLength(150)]
        public string? FullName { get; set; }
        [MaxLength(255)]
        public string? Email { get; set; }
        [MaxLength(50)]
        public string? Role { get; set; }
        public bool? IsActive { get; set; }
    }

    public class ResetAdminUserPasswordRequest
    {
        [Required, MinLength(8), MaxLength(128)]
        public string NewPassword { get; set; } = string.Empty;
    }
}
