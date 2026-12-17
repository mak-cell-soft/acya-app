using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using ms.webapp.api.acya.infrastructure;

namespace ms.webapp.api.acya.Interfaces
{
    /// <summary>
    /// Acquires transaction-scoped concurrency locks for cash register operations in canonical order.
    /// Uses PostgreSQL advisory locks (pg_advisory_xact_lock) on relational databases and keyed
    /// SemaphoreSlim instances when running against EF Core InMemory in unit tests.
    /// </summary>
    public interface ICaisseLockProvider
    {
        Task<IAsyncDisposable> AcquireLocksAsync(
            WoodAppContext context,
            IEnumerable<string> lockKeys,
            CancellationToken ct = default);
    }
}
