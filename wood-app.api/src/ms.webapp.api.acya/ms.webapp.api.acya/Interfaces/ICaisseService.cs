using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using ms.webapp.api.acya.core.Entities.DTOs;
using ms.webapp.api.acya.core.Permissions;

namespace ms.webapp.api.acya.Interfaces
{
    /// <summary>
    /// Authenticated caller context derived strictly from JWT claims (never from client request body).
    /// </summary>
    public class CaisseActorContext
    {
        public int? UserId { get; init; }
        public bool IsAdmin { get; init; }
        public int? DefaultSiteId { get; init; }
        public CaissePermissions Permissions { get; init; } = new();

        public bool CanAccessSite(int siteId) => IsAdmin || (DefaultSiteId.HasValue && DefaultSiteId.Value == siteId);
    }

    public class CaisseOperationResult<T>
    {
        public bool IsSuccess { get; init; }
        public int StatusCode { get; init; }
        public T? Data { get; init; }
        public string? ErrorCode { get; init; }
        public string? ErrorMessage { get; init; }

        public static CaisseOperationResult<T> Success(T data, int statusCode = 200) => new()
        {
            IsSuccess = true,
            StatusCode = statusCode,
            Data = data
        };

        public static CaisseOperationResult<T> Failure(int statusCode, string errorCode, string errorMessage) => new()
        {
            IsSuccess = false,
            StatusCode = statusCode,
            ErrorCode = errorCode,
            ErrorMessage = errorMessage
        };
    }

    public interface ICaisseService
    {
        Task<CaisseOperationResult<CaisseMovementDto>> AddMovementAsync(
            CreateCaisseMovementDto dto,
            CaisseActorContext? actor = null,
            CancellationToken ct = default);

        Task<CaisseOperationResult<IReadOnlyList<CaisseMovementDto>>> ReverseMovementAsync(
            int movementId,
            ReverseCaisseMovementDto dto,
            CaisseActorContext actor,
            CancellationToken ct = default);
    }
}
