using System;
using System.Buffers.Binary;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ms.webapp.api.acya.infrastructure;
using ms.webapp.api.acya.Interfaces;

namespace ms.webapp.api.acya.Services
{
    public class PostgresCaisseLockProvider : ICaisseLockProvider
    {
        private static readonly ConcurrentDictionary<string, SemaphoreSlim> InMemoryLocks = new();

        public async Task<IAsyncDisposable> AcquireLocksAsync(
            WoodAppContext context,
            IEnumerable<string> lockKeys,
            CancellationToken ct = default)
        {
            var orderedKeys = OrderLockKeysCanonically(lockKeys);
            if (orderedKeys.Count == 0)
            {
                return NoOpAsyncDisposable.Instance;
            }

            if (context.Database.IsNpgsql())
            {
                foreach (var key in orderedKeys)
                {
                    long lockId = ComputeAdvisoryLockKey(key);
                    await context.Database.ExecuteSqlInterpolatedAsync(
                        $"SELECT pg_advisory_xact_lock({lockId})",
                        ct);
                }

                // PostgreSQL pg_advisory_xact_lock is automatically released on COMMIT/ROLLBACK.
                return NoOpAsyncDisposable.Instance;
            }

            // Fallback for EF Core InMemory unit tests: acquire process-local semaphores in canonical order.
            var acquired = new List<SemaphoreSlim>(orderedKeys.Count);
            try
            {
                foreach (var key in orderedKeys)
                {
                    var sem = InMemoryLocks.GetOrAdd(key, _ => new SemaphoreSlim(1, 1));
                    await sem.WaitAsync(ct);
                    acquired.Add(sem);
                }
            }
            catch
            {
                for (int i = acquired.Count - 1; i >= 0; i--)
                {
                    acquired[i].Release();
                }
                throw;
            }

            return new SemaphoreReleaser(acquired);
        }

        /// <summary>
        /// Orders lock keys canonically to prevent deadlocks:
        /// 1. Schema name (alphabetical)
        /// 2. CAISSE_PRINCIPALE (rank 0) BEFORE CAISSE_SITE:{id} (rank 1, ascending numeric id)
        /// 3. Any other keys (rank 2, ordinal)
        /// </summary>
        public static IReadOnlyList<string> OrderLockKeysCanonically(IEnumerable<string> lockKeys)
        {
            return lockKeys
                .Where(k => !string.IsNullOrWhiteSpace(k))
                .Select(k => k.Trim())
                .Distinct(StringComparer.Ordinal)
                .OrderBy(GetCanonicalSortTuple)
                .ToList();
        }

        private static (string Schema, int Rank, long NumericId, string RawKey) GetCanonicalSortTuple(string key)
        {
            // Expected format: "{schema}:CAISSE_PRINCIPALE" or "{schema}:CAISSE_SITE:{siteId}"
            var parts = key.Split(':');
            var schema = parts.Length > 0 ? parts[0] : string.Empty;
            var scope = parts.Length > 1 ? parts[1] : key;

            if (string.Equals(scope, "CAISSE_PRINCIPALE", StringComparison.OrdinalIgnoreCase))
            {
                return (schema, 0, 0, key);
            }

            if (string.Equals(scope, "CAISSE_SITE", StringComparison.OrdinalIgnoreCase))
            {
                long siteId = parts.Length > 2 && long.TryParse(parts[2], out var parsed) ? parsed : long.MaxValue;
                return (schema, 1, siteId, key);
            }

            return (schema, 2, 0, key);
        }

        public static long ComputeAdvisoryLockKey(string key)
        {
            var hash = SHA256.HashData(Encoding.UTF8.GetBytes(key));
            return BinaryPrimitives.ReadInt64BigEndian(hash.AsSpan(0, 8));
        }

        private sealed class NoOpAsyncDisposable : IAsyncDisposable
        {
            public static readonly NoOpAsyncDisposable Instance = new();
            public ValueTask DisposeAsync() => ValueTask.CompletedTask;
        }

        private sealed class SemaphoreReleaser : IAsyncDisposable
        {
            private readonly List<SemaphoreSlim> _semaphores;
            private bool _disposed;

            public SemaphoreReleaser(List<SemaphoreSlim> semaphores)
            {
                _semaphores = semaphores;
            }

            public ValueTask DisposeAsync()
            {
                if (_disposed) return ValueTask.CompletedTask;
                _disposed = true;

                for (int i = _semaphores.Count - 1; i >= 0; i--)
                {
                    _semaphores[i].Release();
                }

                return ValueTask.CompletedTask;
            }
        }
    }
}
