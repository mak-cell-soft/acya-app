# ACYA Élancé — Historical Pending Inter-Site Transfers Investigation Report

**Date:** 2026-11-27  
**Reference Tenant:** `socofeb` (`https://socofeb.acya.site/stock?tab=transfers`)  
**Scope:** Multi-tenant ERP (`elance-app.ui` + `wood-app.api` + PostgreSQL schema-per-tenant)  
**Mode:** Read-Only Technical Investigation & Implementation Proposal (no application code, database schemas, migrations, or production data modified)

---

## Executive Summary

Historical inter-site stock transfers that remain in `Pending` (`Status = 1`) for more than **1 calendar month (~30 days)** disappear from the **Stock & Logistique → Transferts Logistiques** register (`/stock?tab=transfers`), while remaining visible in the receiving site's **Notification Panel** (`Tableau des Alertes → Expéditions Inter-Sites En Transit`).

- **Exact Root Cause:** A hardcoded backend date filter in [`StockRepository.GetStockTransfersInfos`](../../wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs#L414-L428):
  ```csharp
  var lastMonth = DateTime.Now.AddMonths(-1);
  ...
  where st.TransferDate > lastMonth
  ```
- **Validation Code & Receivability:** Original 4-digit validation codes (`tbl_stock_transfer.confirmationcode`) **never expire** and remain permanently persisted in PostgreSQL. `ConfirmTransferAsync` has **no date restriction**. Historical pending transfers are **100% technically receivable today** without recreating transfers or risking stock duplication — the sole operational blocker is that the sender cannot locate transfers older than 1 month in the register to retrieve the validation code.
- **Notifications Gap:** `GET /api/Stock/notifications/missed` queries `tbl_pending_notification` with **no date limit**, which is why old transfers remain visible in the notification dropdown. However, `NotificationDto` does **not** include the persisted `StockTransfer.TransferDate` (dispatch date), and the frontend notification card (`NavbarNotifications`) does **not** render any dispatch date or status badge.

---

## 1. Root Cause of the 30-Day Limitation

### Primary Root Cause — Backend Repository Query

The 30-day restriction originates **exclusively in the backend data-access layer**, specifically in `StockRepository.GetStockTransfersInfos(int? siteId = null)`:

- **File:** `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs` (lines 414–468)
- **Method:** `GetStockTransfersInfos(int? siteId = null)`
- **API Endpoint:** `GET /api/Stock/transfers/infos?siteId={siteId}` (`StockController.cs`, lines 94–99)

```csharp
// StockRepository.cs:414-428
public async Task<IEnumerable<StockTransferInfoDto>> GetStockTransfersInfos(int? siteId = null)
{
  var lastMonth = DateTime.Now.AddMonths(-1);
  var query = from st in context.StockTransfers
              join docexit in context.Documents on st.ExitDocumentId equals docexit.Id
              join docreceipt in context.Documents on st.ReceiptDocumentId equals docreceipt.Id
              join ssexit in context.SalesSites on docexit.SalesSiteId equals ssexit.Id
              join ssreceipt in context.SalesSites on docreceipt.SalesSiteId equals ssreceipt.Id
              join tr in context.Transporters on st.TransporterId equals tr.Id into trGroup
              from tr in trGroup.DefaultIfEmpty()
              join vehicle in context.Vehicles on (tr != null ? tr.VehicleId : null) equals vehicle.Id into vehicleGroup
              from vehicle in vehicleGroup.DefaultIfEmpty()
              join merexit in context.DocumentMerchandises on docexit.Id equals merexit.DocumentId
              where st.TransferDate > lastMonth
              select new { st, docexit, docreceipt, ssexit, ssreceipt, tr, vehicle, merexit };
```

### Elimination of Other Potential Causes

| Layer | Checked | Finding |
| :--- | :---: | :--- |
| **Frontend filtering** | Yes | `StockTransfersList.tsx` applies **no date filter**; it renders the entire array returned by `useStockTransfers()`. |
| **Backend API query** | **ROOT CAUSE** | `StockRepository.GetStockTransfersInfos` hardcodes `where st.TransferDate > DateTime.Now.AddMonths(-1)`. |
| **Database views / triggers** | Yes | `tbl_stock_transfer` is a standard PostgreSQL table with no RLS date filter, partitioning purge, or archival job. |
| **Default pagination** | Yes | Neither `/api/Stock/transfers/infos` nor `StockTransfersList.tsx` implements pagination. |
| **Notification service** | Yes | `GetMissedNotifications` has **no date filter** (which is why notifications keep showing transfers >30 days old). |

### Secondary / Contributing Findings

1. **Unused & Defective Existing Filter Endpoint:** `GET /api/Stock/transfers/filtered` (`StockController.cs:110–131` → `StockService.GetFilteredStockTransfersAsync` → `StockRepository.GetFilteredStockInfosTransfers`, lines 606–681) has no 30-day restriction, **but**:
   - It is never called by `elance-app.ui`.
   - It only supports `fromDate`, `toDate`, `originSiteId`, `destinationSiteId` (no reference search, no `status` filter, no `olderPendingOnly` filter, no pagination, no ordering).
   - It inner-joins `DocumentMerchandises` **without deduplicating by transfer** (unlike `GetStockTransfersInfos` which groups by `{DocSortie, DocReception}`), causing **duplicate transfer rows** whenever a transfer contains multiple articles.
2. **Non-UTC Cutoff & Missing Ordering:** `GetStockTransfersInfos` uses `DateTime.Now.AddMonths(-1)` (server-local time and variable calendar month length of 28–31 days) and lacks an explicit `ORDER BY TransferDate DESC`.
3. **No Search / Filter UI in Register:** `StockTransfersList.tsx` currently renders a flat table with no search input, no status filter, no date range controls, and no pagination.
4. **Clarification on Multi-Site vs. Multi-Tenant Model:** In ACYA App, inter-site stock transfers occur between two **SalesSites** (`tbl_sales_site`) belonging to the **same tenant** (within `tenant_{slug}` schema). Tenants are strictly isolated at the PostgreSQL schema boundary (`tenant_socofeb`, `tenant_socobois`, etc.).

---

## 2. Complete Frontend / Backend / Database Execution Path

### A. Transfer Creation & Dispatch

1. **Frontend:** `elance-app.ui/src/app/stock/transfer/new/page.tsx`
   - Calls `stockService.transferStock(payload)` (`elance-app.ui/src/services/components/stock.service.ts:30–33`) → `POST /api/Stock/process-transfer`.
   - Immediately receives `ConfirmationCode` in the response and opens `PrintVariantDialog` (`StockTransferStandard` / `StockTransferLight`) showing `Code Conf: {confirmationCode}`.
2. **Backend Controller:** `StockController.PreocessStockTransfer` (`StockController.cs:141–162`)
   - Invokes `_stockService.InitiateTransferAsync(dto, autoConfirm: false)`.
3. **Backend Service:** `StockService.InitiateTransferAsync` (`StockService.cs:82–337`)
   - Opens an atomic DB transaction (`_context.Database.BeginTransactionAsync()`).
   - Creates `exitDoc` (`TransactionType.Retrieve`, `SalesSiteId = dto.originSiteId`) and `receiptDoc` (`TransactionType.Add`, `SalesSiteId = dto.destinationSiteId`) in `tbl_document`.
   - Generates a random 4-digit PIN: `new Random().Next(0, 10000).ToString("D4")` (line 188).
   - Creates `StockTransfer` in `tbl_stock_transfer` with `Status = TransferStatus.Pending` (1), `TransferDate = dto.transferDate`, `ConfirmationCode = generatedPin`, `RevisionNumber = 1`.
   - Commits transaction, then deducts **only origin stock** via `_repository.UpdateStockForTransfer(exitDoc.Id, null)` (line 296).
   - Dispatches notifications (lines 300–318):
     1. `SendTransferNotificationAsync` → SignalR `ReceiveTransferNotification` to `tenant:{slug}:site-{destId}`.
     2. `QueueNotificationAsync` → inserts into `tbl_pending_notification` and attempts immediate SignalR `RetryReceiveNotification`.
     3. `_appNotificationService.NotifyAsync` → inserts into `tbl_app_notifications` and pushes SignalR `ReceiveSystemNotification` + FCM push.

### B. Transfers Register Listing (`/stock?tab=transfers`)

1. **Page:** `elance-app.ui/src/app/stock/page.tsx` (lines 69, 238) renders `<StockTransfersList />` when `?tab=transfers`.
2. **Component:** `elance-app.ui/src/components/stock/stock-transfers-list.tsx` (line 65) calls `useStockTransfers()`.
3. **Hook:** `elance-app.ui/src/hooks/use-stock.ts` (lines 72–77) calls `stockService.getStockTransfers(siteId)`.
4. **Service:** `elance-app.ui/src/services/components/stock.service.ts` (lines 35–41) sends `GET /api/Stock/transfers/infos?siteId={user.defaultSiteId}` via Axios (`src/lib/axios.ts`, which attaches `X-Tenant-Slug` and `Authorization: Bearer`).
5. **Backend Pipeline:**
   - `TenantMiddleware` (`Middleware/TenantMiddleware.cs`) resolves tenant slug, validates JWT `tenant_slug` claim, and sets `TenantContext.SchemaName = "tenant_{slug}"`.
   - `StockController.GetStockTransfersInfos` (`StockController.cs:94–99`) → `StockService.GetStockTransfersInfosAsync` (`StockService.cs:1462–1465`) → `StockRepository.GetStockTransfersInfos` (`StockRepository.cs:414–468`).
   - **Query drops all rows where `st.TransferDate <= DateTime.Now.AddMonths(-1)`.**
   - When `siteId` is supplied, filters `docexit.SalesSiteId == siteId || docreceipt.SalesSiteId == siteId`.

### C. Transfer Details Inspection & Print

1. Clicking **"Voir"** in `StockTransfersList.tsx` (lines 84–91, 271) triggers `GET /api/Stock/transfers/details?originDoc={docSortie}&receiptDoc={docReception}`.
2. `StockController.GetStockTransfersInfosDetails` (`StockController.cs:101–108`) → `StockService.GetStockTransfersDetailsAsync` (`StockService.cs:1467–1481`) → `StockRepository.GetStockTransfersInfosDetails` (`StockRepository.cs:470–574`).
3. This query has **no date restriction** and returns `ConfirmationCode` on every `StockTransferDetailsDto` item.
4. **UI Gap:** The details modal in `StockTransfersList.tsx` (lines 307–453) does **not** render `confirmationCode` inline; the sender must click **"Imprimer"** (`PrintVariantDialog` → `StockTransferStandard.tsx:30–32,144–149` or `StockTransferLight.tsx:18–19,107–112`) to read `Code Conf`.

### D. Notification Loading & Reception Workflow

1. **Notification Bootstrap:** `NotificationProvider` (`elance-app.ui/src/hooks/use-notifications.tsx:402–405`) runs on authentication:
   - `fetchMissedNotifications()` → `GET /api/stock/notifications/missed?userId={user.id}` (`StockController.GetMissedNotifications`, lines 262–310) → populates `notifications[]`.
   - `refreshAll()` → `GET /api/notifications/history?limit=50` (`NotificationsController.GetHistory`, lines 64–91) → populates `systemNotifications[]`.
   - SignalR hub `/api/notificationHub` (`NotificationHub.cs`) joins `tenant:{slug}`, `tenant:{slug}:user-{id}`, `tenant:{slug}:role-{role}`, and `tenant:{slug}:site-{siteId}`.
2. **Notification Dropdown:** `NavbarNotifications` (`elance-app.ui/src/components/shared/navbar.tsx:420–704`) renders `notifications[]` under **"Expéditions Inter-Sites En Transit"**.
3. **Reception Modal:** Clicking **"Réceptionner"** calls `openTransferConfirmDialog(tr)` → opens `<GlobalTransferConfirmDialog />` (`elance-app.ui/src/components/stock/global-transfer-confirm-dialog.tsx`), which loads line items via `GET /api/Stock/transfers/details` (no date limit) and prompts for the 4-digit signature code.
4. **Confirmation Execution:** Submitting the code calls `stockService.confirmTransfer(transferId, confirmationCode, comment)` → `POST /api/Stock/confirm-transfer/{transferId}` → `StockController.ConfirmTransfer` (`StockController.cs:164–178`) → `StockService.ConfirmTransferAsync` (`StockService.cs:345–420`):
   - Validates `t.Id == transferId && t.Status == TransferStatus.Pending` and `t.ConfirmationCode == confirmationCode`.
   - Sets `Status = TransferStatus.Confirmed`, `ConfirmedById`, `ConfirmationDate = DateTime.UtcNow`.
   - Credits **only destination stock** via `_repository.UpdateStockForTransfer(null, transfer.ReceiptDocument!.Id)` (line 373).
   - Commits transaction.
   - Finalizes `tbl_pending_notification` row (`_notificationService.UpdateStatusByTransferId(..., TransferStatus.Confirmed)`) and broadcasts `NotificationFinalized`.
   - Creates an `AppNotification` (`"Transfert de stock confirmé"`) for the origin site.

### E. Database Objects (Per-Tenant Schema `tenant_{slug}`)

| Table | Entity / Config | Key Columns |
| :--- | :--- | :--- |
| `tbl_stock_transfer` | `StockTransfer` (`StockTransfer.cs`), `StockTransferConfiguration.cs` | `id`, `exitdocumentid`, `receiptdocumentid`, `transferdate`, `reference`, `notes`, `transporterid`, `creationdate`, `createdbyid`, `status` (`1=Pending, 2=Confirmed, 3=Rejected, 4=Cancelled, 5=Delivered, 6=Failed`), `confirmedbyid`, `confirmationdate`, `rejectionreason`, `confirmationcode` (`VARCHAR(10)`), `revisionnumber`, `updatedate`, `updatedbyid` |
| `tbl_document` | `Document` | `id`, `docnumber`, `type`, `stocktransactiontype`, `salessiteid`, `creationdate`, `updatedate`, `isdeleted` |
| `tbl_document_merchandise` | `DocumentMerchandise` | `id`, `documentid`, `merchandiseid`, `quantity` |
| `tbl_sales_site` | `SalesSite` | `id`, `gouvernorate`, `address` |
| `tbl_stock` | `Stock` | `id`, `salessiteid`, `merchandiseid`, `quantity`, `minimumstock` |
| `tbl_pending_notification` | `PendingNotification` (`StockTransfer.cs:47–80`), `PendingNotificationConfiguration.cs` | `id`, `content` (JSON `NotificationDto`), `targetgroup`, `status`, `retry_count`, `created_at`, `last_attempt_at`, `delivered_at`, `error_message` |
| `tbl_app_notifications` | `AppNotification` (`AppNotification.cs`) | `id`, `title`, `message`, `type`, `priority`, `targetuserid`, `targetrole`, `targetsiteid`, `relatedentityid`, `relatedentitytype`, `isread`, `createdat` |

---

## 3. Notification Behavior Analysis

### Why Notifications Remain Visible After Transfers Disappear from the Register

`StockController.GetMissedNotifications` (`StockController.cs:295–301`) queries `tbl_pending_notification` without any date window:

```csharp
var notifications = await _context.PendingNotifications
    .Where(n => n.Status != TransferStatus.Confirmed &&
                n.Status != TransferStatus.Rejected &&
                n.Status != TransferStatus.Cancelled &&
                (n.TargetGroup == siteId || (tenantSiteGroup != null && n.TargetGroup == tenantSiteGroup)))
    .OrderByDescending(n => n.CreatedAt)
    .ToListAsync();
```

As a result:
- Once a `Pending` transfer ages past 1 month, `StockRepository.GetStockTransfersInfos` stops returning it (`where st.TransferDate > lastMonth`).
- Meanwhile, `tbl_pending_notification` retains the row with `status = 1` (`Pending`) indefinitely, so `GetMissedNotifications` continues returning it on every login/refresh.
- Clicking **"Réceptionner"** works because `GetStockTransfersInfosDetails` has no date filter, leaving the receiver able to open the modal while the sender is locked out of seeing the transfer and its PIN.

### Are Dispatch Dates Available in the Notification Payload?

| Notification Channel | Dispatch Date (`StockTransfer.TransferDate`) in Payload? | Timestamp Currently in Payload | Rendered in Frontend UI? |
| :--- | :--- | :--- | :--- |
| **Section 1: `tbl_pending_notification` → `GET /api/Stock/notifications/missed`** | **NO** — `NotificationDto` (`StockTransferDto.cs:97–125`) does not carry `TransferDate`. | `PendingNotification.CreatedAt` (queue creation timestamp, `DateTime.UtcNow`) and `NotificationDto.CreatedAt`. | **NO** — `use-notifications.tsx:65` maps `date: new Date(item.createdAt)` (and `new Date()` for live SignalR at line 186), and `navbar.tsx:556–588` does **not** render `tr.date` or transfer status at all. |
| **Section 3: `tbl_app_notifications` → `GET /api/notifications/history`** | **NO** — Only stores `AppNotification.CreatedAt` (notification creation time). | `AppNotification.CreatedAt` | **Yes** — `navbar.tsx:662–664` renders `notif.createdAt` (formatted `dd/MM/yyyy à HH:mm`). |

> [!IMPORTANT]
> `PendingNotification.CreatedAt` is **not** guaranteed to equal `StockTransfer.TransferDate`, because users can select a custom dispatch date on `/stock/transfer/new` or update `transferDate` during `UpdateTransferAsync` / `ResendTransferAsync`. Therefore, the notification payload must source the dispatch date directly from the persisted `tbl_stock_transfer.transferdate` column (via a join/lookup in `GetMissedNotifications` and by including `TransferDate` in live SignalR events).

### Multiple Notifications for the Same Transfer: Legitimate Lifecycle vs. Duplicates

Investigation of `StockService.cs` reveals **two distinct phenomena**:

1. **Dual-System Overlap on Dispatch (Unintended UX Duplication):**
   When `InitiateTransferAsync` executes (lines 299–318), it emits **both**:
   - A `PendingNotification` (`tbl_pending_notification`) → displayed in `NavbarNotifications` **Section 1 ("Expéditions Inter-Sites En Transit")** with the **"Réceptionner"** button.
   - An `AppNotification` (`tbl_app_notifications`, title `"Nouveau transfert de stock"`) → displayed in **Section 3 ("Notifications Système")** as a read-only alert.
   - In addition, `QueueNotificationAsync` calls `TryDeliver`, which sends a SignalR `RetryReceiveNotification` event that `use-notifications.tsx` does not subscribe to (harmless, but redundant).
   - **Result:** For a single transfer dispatch, the receiving site sees **two separate cards** in the same notification dropdown (one actionable in Section 1, one informational in Section 3).

2. **Legitimate Lifecycle Notifications:**
   Each subsequent state transition intentionally creates a new `AppNotification` row (while updating the existing `PendingNotification` row in place):
   - `UpdateTransferAsync` (line 949) → `"Transfert de stock modifié"` (to destination)
   - `ResendTransferAsync` (line 1388) → `"Transfert de stock renvoyé"` (to destination)
   - `ConfirmTransferAsync` (line 388) → `"Transfert de stock confirmé"` (to origin)
   - `RejectTransferAsync` (line 483) → `"Transfert de stock rejeté"` (to origin)

3. **Additional Edge Cases Identified:**
   - `tbl_pending_notification` has no `transfer_id` column or unique constraint; `use-notifications.tsx:81` deduplicates client-side by `content.TransferId || item.id`.
   - `NotificationsController.Delete(int transferId)` (`NotificationsController.cs:119`) reads `User.FindFirst("DefaultSite")?.Value` (site **address** string) rather than `DefaultSiteId` (numeric ID), whereas `TargetGroup` is stored as `tenant:{slug}:site-{siteId}`. Dismissing a notification via the `X` button can therefore fail to update `tbl_pending_notification.status`, causing it to reappear after page refresh.

---

## 4. Validation-Code Lifecycle & Accessibility Findings

| Stage | Location | Behavior |
| :--- | :--- | :--- |
| **Generation** | `StockService.InitiateTransferAsync` (`StockService.cs:188`) | 4-digit zero-padded string: `new Random().Next(0, 10000).ToString("D4")`. Regenerated only on stock-affecting edits (`UpdateTransferAsync:842`) or resends (`ResendTransferAsync:1236`). |
| **Persistence** | `tbl_stock_transfer.confirmationcode` (`VARCHAR(10)`) | Stored in plain text alongside the transfer record. **No expiration timestamp, no TTL, no cleanup job.** |
| **Verification** | `StockService.ConfirmTransferAsync` (`StockService.cs:358`) | Exact equality check: `transfer.ConfirmationCode != confirmationCode`, gated by `t.Status == TransferStatus.Pending`. |
| **Sender Access Today** | `StockTransferStandard.tsx:30–32,144–149`, `StockTransferLight.tsx:18–19,107–112` | Shown immediately after creation/resend on the printable voucher, and retrievable later only by opening the transfer in `/stock?tab=transfers` and clicking **"Imprimer"**. **Not displayed in the details modal itself.** |
| **Unused Backend Endpoint** | `StockController.GetConfirmationCode` (`StockController.cs:312–318`) | `GET /api/Stock/confirmation-code/{transferId}` exists and returns `transfer.ConfirmationCode`, but is unused by the frontend and currently lacks site-ownership / authorization checks. |

### Security Finding on Validation Code Exposure

Currently:
- `StockRepository.GetStockTransfersInfos` (line 455), `GetStockTransfersInfosDetails` (line 566), `GetStockTransferInfoById` (line 400), and `GetFilteredStockInfosTransfers` (line 672) **all return `ConfirmationCode` unconditionally** to both origin and destination users.
- `StockTransferInfoDto` (`StockTransferDto.cs:25–47`) **omits `OriginSiteId` and `DestinationSiteId`**, even though the frontend TypeScript interface (`types/stock.ts:84–85`) expects them. Consequently, `isOriginUser(tr)` in `StockTransfersList.tsx:50–54` falls through `if (!tr.originSiteId || !user?.defaultSiteId) return true;`, treating every user as an origin user.
- **Recommendation:** Populate `OriginSiteId` and `DestinationSiteId` in `StockTransferInfoDto` and **redact `ConfirmationCode` (`null`) server-side** whenever the authenticated caller is neither an Admin/SuperAdmin nor assigned to `OriginSiteId`. This ensures the sender can always retrieve the code while preventing the receiver from reading it from API responses.

---

## 5. Technical Receivability of Historical Pending Transfers

**Conclusion: YES — Historical pending transfers remain 100% technically receivable with zero data repair or recreation required.**

Verification against `StockService.ConfirmTransferAsync` (`StockService.cs:345–420`):

1. **No Date / Age Restriction:** Query filters only on `t.Id == transferId && t.Status == TransferStatus.Pending`.
2. **Original Code Still Valid:** `tbl_stock_transfer.confirmationcode` is unchanged and matched directly against the submitted code.
3. **No Stock Duplication:**
   - On dispatch (`InitiateTransferAsync`, `autoConfirm = false`), `UpdateStockForTransfer(exitDoc.Id, null)` deducted stock **only at the origin site**.
   - On confirmation (`ConfirmTransferAsync`), `UpdateStockForTransfer(null, transfer.ReceiptDocument!.Id)` credits stock **only at the destination site** inside an atomic database transaction.
   - Origin stock is never deducted a second time.
4. **No Double Reception:** `Status` transitions atomically from `Pending` (1) to `Confirmed` (2). Any second confirmation attempt fails at line 353 (`t.Status == TransferStatus.Pending`) and returns `"Transfer not found or already processed"`.
5. **Notification Cleanup:** Upon confirmation, `_notificationService.UpdateStatusByTransferId` marks the matching `tbl_pending_notification` row as `Confirmed` and broadcasts `NotificationFinalized` to remove it from the receiver's active notification drawer.

---

## 6. Proposed Frontend Modifications

### A. Transfers Register (`elance-app.ui/src/components/stock/stock-transfers-list.tsx`)

1. **Preserve Default Recent Behavior:** By default on initial load, display recent transfers (last 30 days, paginated, sorted newest first) matching current UX expectations.
2. **Add Server-Backed Filter & Search Bar:**
   - **Reference search input** (debounced, searches `reference`, `docSortie`, `docReception`).
   - **Status selector:** `Tous`, `En attente` (`1`), `Confirmé` (`2`), `Rejeté` (`3`), `Annulé` (`4`).
   - **Date range pickers:** `Date début` (`fromDate`) and `Date fin` (`toDate`).
   - **Dedicated quick-filter toggle:** **"En attente > 30 jours"** (`olderPendingOnly=true`), displaying a count badge (from backend `historicalPendingCount`) when historical pending transfers exist. When activated, it queries **all** `Pending` transfers older than 30 days across all history regardless of age, with server-side pagination (`page`, `pageSize`).
   - **"Réinitialiser" button** to return to the default recent view.
3. **Pagination Controls:** Standard Previous / Next / Page indicator (`Page X sur Y — Z transferts`) driven by backend `totalCount` and `totalPages`.
4. **Sender Validation Code Access in Details Modal:**
   - In the `StockTransfersList.tsx` Details Dialog, when `selectedTransfer.status === TransferStatus.Pending` and `selectedTransfer.confirmationCode` is present (server-authorized for origin user / Admin only), display a dedicated **"Code de validation (expéditeur)"** badge with a one-click Copy button alongside the existing **"Imprimer"** button.
   - Fix `isOriginUser(tr)` to rely on the real `tr.originSiteId` returned by the backend (defaulting to `false` for non-admin if site IDs do not match).

### B. Hooks, Services & Types

- **`elance-app.ui/src/types/stock.ts`**:
  - Add `StockTransferSearchParams` (`reference`, `status`, `fromDate`, `toDate`, `olderPendingOnly`, `siteId`, `page`, `pageSize`) and `PagedStockTransfersResponse` (`items`, `totalCount`, `page`, `pageSize`, `totalPages`, `historicalPendingCount`).
  - Add `itemsCount?: number` to `StockTransferInfo`.
- **`elance-app.ui/src/services/components/stock.service.ts`**:
  - Add `searchStockTransfers(params: StockTransferSearchParams)` calling `GET /api/Stock/transfers/search`.
  - Keep `getStockTransfers(siteId)` intact for backwards compatibility.
- **`elance-app.ui/src/hooks/use-stock.ts`**:
  - Add `useStockTransfersSearch(params)` using TanStack Query with `placeholderData: keepPreviousData` for smooth pagination.

### C. Notification Presentation (`navbar.tsx`, `use-notifications.tsx`, `notification.service.ts`, `global-transfer-confirm-dialog.tsx`)

- **`notification.service.ts`**: Extend `TransferNotification` with:
  - `dispatchDate?: string` (actual persisted `StockTransfer.TransferDate`, ISO string)
  - `status?: TransferStatus` (live status from `tbl_stock_transfer`)
  - `originSite: string` (correctly typed as string, currently mistyped as `number` on line 25!)
- **`use-notifications.tsx`**:
  - Map `dispatchDate` from the enriched `GET /api/Stock/notifications/missed` response (`item.transferDate`) and from live `ReceiveTransferNotification` SignalR events (`transfer.transferDate`) — **never** substituting `createdAt` or `new Date()` as the dispatch date.
  - Map `status` from `item.status` (defaulting to `TransferStatus.Pending` on live dispatch events).
- **`navbar.tsx` (`NavbarNotifications`, Section 1, lines 550–591)**:
  - Render all 5 required fields clearly on each inter-site transfer notification card:
    1. **Transfer reference** (`tr.transferRef` / fallback `tr.exitDocNumber`)
    2. **Sender site** (`Origine: {tr.originSite}`)
    3. **Dispatch date** (formatted `tr.dispatchDate` from persisted `StockTransfer.TransferDate`, plus a subtle amber `> 30j` indicator if older than 30 days)
    4. **Number of articles** (`{tr.itemsCount} article(s)`)
    5. **Current status badge** (`TransferStatus_FR[tr.status]`, e.g., `En attente`)
- **`global-transfer-confirm-dialog.tsx`**:
  - Display the persisted dispatch date (`selectedTransferForConfirm.dispatchDate`) in the voucher header box alongside Origin Site and Exit Doc Number.

---

## 7. Proposed Backend Modifications

All changes preserve existing transfer creation, dispatch, stock movement, reception, rejection, edit, and resend workflows.

### A. New Paginated & Filtered Transfers Search Endpoint

- **Controller:** `StockController.cs`
  - Add `[Authorize]` (or ensure consistent JWT enforcement) and new endpoint:
    ```csharp
    [HttpGet("transfers/search")]
    public async Task<ActionResult<PagedStockTransfersDto>> SearchStockTransfers([FromQuery] StockTransferFilterDto filter)
    ```
  - Derive caller identity (`userId`, `role`, `siteId`) from JWT claims (`ClaimTypes.NameIdentifier`, `ClaimTypes.Role`, `DefaultSiteId`). For non-Admin users, enforce site scoping (`originSiteId == userSiteId || destinationSiteId == userSiteId`).
  - Keep `GET /api/Stock/transfers/infos` untouched for backwards compatibility.
- **DTOs:** `StockTransferDto.cs`
  - Add `OriginSiteId` (`int`), `DestinationSiteId` (`int`), `ItemsCount` (`int`) to `StockTransferInfoDto`.
  - Add `StockTransferFilterDto`:
    - `int? SiteId`
    - `string? Reference` (matches `st.Reference`, `docexit.DocNumber`, `docreceipt.DocNumber` via case-insensitive `EF.Functions.ILike`)
    - `TransferStatus? Status`
    - `DateTime? FromDate`
    - `DateTime? ToDate`
    - `bool OlderPendingOnly = false`
    - `int OlderThanDays = 30` (clamped `>= 1`)
    - `int Page = 1`, `int PageSize = 20` (clamped `1..100`)
  - Add `PagedStockTransfersDto`:
    - `IEnumerable<StockTransferInfoDto> Items`
    - `int TotalCount`, `int Page`, `int PageSize`, `int TotalPages`
    - `int HistoricalPendingCount` (count of `Status == Pending && TransferDate < UtcNow.AddDays(-30)` visible to the caller's site/role)
- **Repository:** `StockRepository.SearchStockTransfersAsync(StockTransferFilterDto filter, int? callerSiteId, bool isAdmin)`
  - Query `context.StockTransfers` directly (joining `ExitDocument`, `ReceiptDocument`, `SalesSites`, `Transporter`, `Vehicle` — **no inner join on `DocumentMerchandises`**, eliminating duplicate rows!).
  - Compute `ItemsCount = context.DocumentMerchandises.Count(dm => dm.DocumentId == st.ExitDocumentId)` in SQL projection (no N+1).
  - Filter logic:
    - If `filter.OlderPendingOnly == true`:
      - `st.Status == TransferStatus.Pending` (strictly dispatched, not received, not rejected, not cancelled)
      - `st.TransferDate < DateTime.UtcNow.AddDays(-filter.OlderThanDays)`
      - **No lower date bound** — retrieves all historical pending transfers regardless of age.
    - Else:
      - Apply explicit `Reference`, `Status`, `FromDate`, `ToDate` filters if provided.
      - If **no** search/date/status filter is provided, apply default recent window `st.TransferDate >= DateTime.UtcNow.AddDays(-30)` to preserve existing register behavior.
  - Apply `OrderByDescending(x => x.TransferDate).ThenByDescending(x => x.Id)`, compute `TotalCount` via `CountAsync()`, then `Skip((page - 1) * pageSize).Take(pageSize).ToListAsync()`.
  - **ConfirmationCode Redaction:** Only populate `ConfirmationCode` if `isAdmin || (callerSiteId.HasValue && x.OriginSiteId == callerSiteId.Value)`; otherwise set `null`.

### B. Enriched Missed-Notifications Endpoint & Live SignalR Payload

- **Clean Architecture Refactor:** Move the missed-notification query from `StockController.GetMissedNotifications` into `NotificationService.GetEnrichedMissedNotificationsAsync(int userId, string? defaultSiteAddress)`.
- **Batch Lookup (Zero N+1):**
  1. Fetch active `PendingNotification` rows for the user's site group (`tenant:{slug}:site-{siteId}` or legacy `{siteId}`).
  2. Parse distinct `TransferId`s from `Content` JSON.
  3. Execute a **single batched query** against `context.StockTransfers` (`WHERE st.Id IN (@transferIds)`) projecting `Id`, `Reference`, `TransferDate`, `Status`, `ExitDocNumber`, `ReceiptDocNumber`, `OriginSite` (`Gouvernorate` / `Address`), `DestinationSiteId`, and `ItemsCount`.
  4. **Self-healing filter:** Return only notifications whose live `StockTransfer.Status == TransferStatus.Pending` (excluding any orphaned notifications for already confirmed/rejected/cancelled transfers).
  5. Return a structured DTO (`PendingTransferNotificationDto`) that retains backwards-compatible fields (`id`, `content`, `targetGroup`, `createdAt`, `status`) **plus** authoritative live transfer fields (`transferId`, `transferRef`, `originSite`, `transferDate`, `itemsCount`, `transferStatus`, `exitDocNumber`, `receiptDocNumber`, `destinationSiteId`).
- **Live SignalR & Queued DTO:**
  - Add `DateTime? TransferDate` to `NotificationDto` (`StockTransferDto.cs:97`) and populate `TransferDate = transfer.TransferDate` in `SendTransferNotificationAsync` (`StockService.cs:1600`), `QueueNotificationAsync` (`StockService.cs:1623`), `UpdateTransferAsync` (`StockService.cs:916`), and `ResendTransferAsync` (`StockService.cs:1316,1363`).
- **Secondary Fix:** In `NotificationsController.Delete(int transferId)` (`NotificationsController.cs:119`), resolve `DefaultSiteId` first (falling back to `DefaultSite` address lookup via `tbl_sales_site`) so notification dismissal matches `tenant:{slug}:site-{siteId}`.
- **Security Hardening:** Enforce `[Authorize]` and origin-site/Admin authorization on `StockController.GetConfirmationCode` (`StockController.cs:312`) and derive `ConfirmedByUserId` / `RejectedByUserId` from JWT `ClaimTypes.NameIdentifier` when authenticated.

---

## 8. Database Migration Requirements

### Schema Changes
**None required.** All necessary columns already exist in `tbl_stock_transfer` (`transferdate`, `status`, `confirmationcode`, `reference`, `exitdocumentid`, `receiptdocumentid`).

### Index Analysis

Current indexes on `tbl_stock_transfer` (`wood-app.api/db/FullDb_Migration/full_migration.sql:567–577`):
- `PK_tbl_stock_transfer (id)`
- `IX_tbl_stock_transfer_createdbyid (createdbyid)`
- `IX_tbl_stock_transfer_exitdocumentid (exitdocumentid)`
- `IX_tbl_stock_transfer_receiptdocumentid (receiptdocumentid)`
- `ix_tbl_stock_transfer_reference (reference) WHERE reference IS NOT NULL`
- `ix_tbl_stock_transfer_transferdate (transferdate)`
- `IX_tbl_stock_transfer_transporterid (transporterid)`

**Gap:** There is **no index on `status`** or composite `(status, transferdate DESC)`. Historical pending queries (`WHERE status = 1 AND transferdate < ... ORDER BY transferdate DESC`) and status-filtered pagination will benefit significantly from a composite index and/or partial pending index.

### Proposed Idempotent Multi-Tenant Migration

- **File:** `wood-app.api/db/wood/v0.45/01_add_stock_transfer_status_date_index.sql`
- **Baseline Sync:** Add the same `CREATE INDEX IF NOT EXISTS` statements to `wood-app.api/db/FullDb_Migration/full_migration.sql`.

```sql
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (
        SELECT schema_name
        FROM information_schema.schemata
        WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public'
    ) LOOP
        IF EXISTS (
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = r.schema_name
              AND table_name = 'tbl_stock_transfer'
        ) THEN
            EXECUTE format('
                CREATE INDEX IF NOT EXISTS ix_tbl_stock_transfer_status_transferdate
                ON %I.tbl_stock_transfer (status, transferdate DESC);
            ', r.schema_name);

            EXECUTE format('
                CREATE INDEX IF NOT EXISTS ix_tbl_stock_transfer_pending_date
                ON %I.tbl_stock_transfer (transferdate DESC)
                WHERE status = 1;
            ', r.schema_name);
        END IF;
    END LOOP;
END $$;
```

- **Why both?**
  - `ix_tbl_stock_transfer_status_transferdate (status, transferdate DESC)` accelerates general status + date-range filtered pagination.
  - `ix_tbl_stock_transfer_pending_date (transferdate DESC) WHERE status = 1` is a compact partial index containing only `Pending` rows, making `olderPendingOnly=true` and `historicalPendingCount` near-instantaneous even on tenants with tens of thousands of historical confirmed transfers.

---

## 9. Multi-Tenant Impact Assessment

| Dimension | Assessment |
| :--- | :--- |
| **Schema Resolution** | All new repository queries execute through scoped `WoodAppContext` whose `SchemaName` is dynamically resolved by `TenantMiddleware` (`tenant_{slug}`). No schema name is ever hardcoded. |
| **Cross-Tenant Isolation** | `TenantMiddleware` cross-validates JWT `tenant_slug` against `X-Tenant-Slug` / host subdomain and rejects mismatches with HTTP `403`. `TenantModelCacheKeyFactory` isolates EF Core compiled models per schema. |
| **SignalR Isolation** | All transfer notifications continue using `tenant:{slug}:site-{siteId}` groups enforced by `NotificationHub.OnConnectedAsync` and `JoinGroup`. |
| **All-Tenant Compatibility** | Zero dependency on `socofeb` identifiers, site IDs, or custom settings. Works identically for `socofeb`, `socobois`, `mansour`, `piqbit`, and any future tenant provisioned via `full_migration.sql`. |
| **Migration Safety** | The `DO $$ ... LOOP` script iterates over all `tenant_%` schemas and `public` with `IF EXISTS` table guards and `IF NOT EXISTS` index guards, making it 100% idempotent and safe to re-run. |

---

## 10. Performance & Security Considerations

### Performance
- **No Unbounded Queries:** All historical searches use SQL-level `WHERE`, `ORDER BY`, `Skip/Take` pagination (`pageSize` capped at `100`).
- **No Frontend Full-Dataset Loading:** Browser only receives the active page (default 20 records).
- **No N+1 Queries:**
  - Transfer list query removes the `DocumentMerchandises` join fan-out and projects `ItemsCount` via SQL scalar count.
  - Missed-notifications enrichment uses a single batched `WHERE st.Id IN (...)` lookup.
- **Index-Backed Lookups:** Supported by `ix_tbl_stock_transfer_status_transferdate` and `ix_tbl_stock_transfer_pending_date`.

### Security
- **Validation Code Protection (No Weakening):**
  - 4-digit PIN verification in `ConfirmTransferAsync` remains strictly enforced without bypass or expiry workarounds.
  - `ConfirmationCode` is **redacted (`null`) server-side** in search/detail/code responses for destination-only users, and exposed only to origin-site users and Admins.
  - `GET /api/Stock/confirmation-code/{transferId}` is protected with `[Authorize]` and origin-site/Admin authorization.
- **State Machine Integrity:** `ConfirmTransferAsync` continues requiring `Status == TransferStatus.Pending` inside an atomic DB transaction, preventing double reception or confirmation of rejected/cancelled transfers.
- **Site & Tenant Authorization:** Non-admin users can only query transfers where their `DefaultSiteId` is either the origin or destination site, strictly inside their authenticated tenant schema.

---

## 11. Regression Test Plan

### Backend Unit & Integration Tests (`wood-app.api/tests/`)

1. **Preserve Existing Suite:** Run all 29 tests in `StockTransferTests.cs` and all 8 tests in `TenantNotificationIsolationTests.cs` — 100% must pass unchanged.
2. **New Tests in `StockTransferTests.cs`:**
   - `SearchTransfers_OlderPendingOnly_ReturnsHistoricalPendingTransfersBeyond30Days`: Seed transfers aged 5 days (`Pending`), 45 days (`Pending`), 180 days (`Pending`), 60 days (`Confirmed`), 60 days (`Rejected`), 60 days (`Cancelled`). Assert `olderPendingOnly=true` returns **only** the 45-day and 180-day `Pending` transfers.
   - `SearchTransfers_DefaultFilters_Preserves30DayRecentWindow`: Assert default search returns only recent transfers (≤ 30 days) and reports accurate `HistoricalPendingCount = 2`.
   - `SearchTransfers_ByReferenceAndDateRange_ReturnsMatchingPaginatedResults`: Verify reference search (`Reference`, `DocSortie`, `DocReception`), date bounds, pagination (`Page`, `PageSize`, `TotalCount`), and zero duplicate rows on multi-article transfers.
   - `ConfirmTransfer_HistoricalPendingTransfer_SucceedsWithOriginalCode_AndPreventsDoubleConfirm`: Confirm a 90-day-old `Pending` transfer using its original `ConfirmationCode`; assert destination stock increases once, origin stock is untouched, status becomes `Confirmed`, and a second confirmation attempt fails.
   - `SearchTransfers_ConfirmationCode_VisibleToOriginAndAdmin_RedactedForDestination`: Verify destination-only user receives `ConfirmationCode == null`, while origin user and Admin receive the persisted code.
   - `GetMissedNotifications_ReturnsPersistedTransferDate_AndExcludesConfirmedTransfers`: Verify returned `TransferDate` matches `StockTransfer.TransferDate` (distinct from `PendingNotification.CreatedAt`), includes live `Status`, and excludes transfers whose live status is `Confirmed`.
3. **New Test in `TenantNotificationIsolationTests.cs`:**
   - `SearchTransfers_TenantIsolation_HistoricalPendingNotVisibleAcrossTenants`: Verify Tenant A's historical pending transfers and notifications are never accessible from Tenant B.

### Frontend Validation (`elance-app.ui/`)

- `npx tsc --noEmit` (zero TypeScript errors)
- `npm run lint` (zero lint errors)
- `npm run build` (clean production build)
- Manual E2E verification on staging/test tenant:
  - Create new transfer → verify dispatch, stock deduction, PIN print, live notification with dispatch date & status.
  - Verify `/stock?tab=transfers` default view still shows recent transfers normally.
  - Toggle **"En attente > 30 jours"** → verify old pending transfers load paginated, sender can view/copy PIN or print voucher, receiver can complete reception in `GlobalTransferConfirmDialog`, stock updates once, and notification clears.
  - Verify rejection and edit/resend workflows remain unaffected.

---

## 12. Recommended Implementation Sequence

1. **Step 1 — Database Index Migration (Low Risk, Non-Breaking)**
   - Create `wood-app.api/db/wood/v0.45/01_add_stock_transfer_status_date_index.sql` and update `wood-app.api/db/FullDb_Migration/full_migration.sql`.
   - Update `StockTransferConfiguration.cs` Fluent API to reflect the new index definitions.
2. **Step 2 — Backend Search Endpoint & PIN Authorization**
   - Add `StockTransferFilterDto`, `PagedStockTransfersDto`, and `OriginSiteId` / `DestinationSiteId` / `ItemsCount` on `StockTransferInfoDto`.
   - Implement `StockRepository.SearchStockTransfersAsync`, `IStockService` / `StockService.SearchStockTransfersAsync`, and `GET /api/Stock/transfers/search` in `StockController`.
   - Enforce origin/Admin `ConfirmationCode` visibility and harden `GetConfirmationCode`.
3. **Step 3 — Backend Notification Enrichment**
   - Implement batched `StockTransfer` lookup in `NotificationService` for `GET /api/Stock/notifications/missed` returning persisted `TransferDate`, live `Status`, `OriginSite`, `ItemsCount`, and `Reference`.
   - Include `TransferDate` in `NotificationDto` and SignalR `ReceiveTransferNotification` payloads.
   - Fix `NotificationsController.Delete` site ID resolution.
4. **Step 4 — Backend Automated Tests**
   - Add unit/integration tests covering all historical search, reception integrity, PIN redaction, notification enrichment, and multi-tenant isolation scenarios.
   - Run `dotnet test tests/ms.webapp.api.acya.tests.csproj`.
5. **Step 5 — Frontend Register & Notification UI**
   - Update `types/stock.ts`, `services/components/stock.service.ts`, `hooks/use-stock.ts`.
   - Add filter bar, **"En attente > 30 jours"** toggle, pagination, and origin-only PIN display to `StockTransfersList.tsx`.
   - Update `notification.service.ts`, `use-notifications.tsx`, `navbar.tsx`, and `global-transfer-confirm-dialog.tsx` to display persisted dispatch date, sender site, article count, reference, and current status.
   - Run `npx tsc --noEmit`, `npm run lint`, and `npm run build`.
6. **Step 6 — Safe Production Rollout (After Approval)**
   - Apply idempotent SQL index migration across tenant schemas.
   - Targeted rebuild & restart of `api` then `elance-app-ui` using `sudo docker compose build --no-cache` and `sudo docker compose up -d --no-deps` (never `docker compose down` or `--remove-orphans`).
