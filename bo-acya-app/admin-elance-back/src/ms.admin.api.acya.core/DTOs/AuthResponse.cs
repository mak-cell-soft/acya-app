using System;
using System.Collections.Generic;

namespace ms.admin.api.acya.core.DTOs
{
    public class AuthResponse
    {
        public long UserId { get; set; }
        public string Token { get; set; } = string.Empty;
        public string Username { get; set; } = string.Empty;
        public string? FullName { get; set; }
        public string? Email { get; set; }
        public string Role { get; set; } = "SUPER_ADMIN";
        public IReadOnlyList<string> Permissions { get; set; } = Array.Empty<string>();
    }
}
