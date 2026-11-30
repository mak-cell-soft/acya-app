# ACYA – P0 Transactional Email Recovery Report

**Date:** 2026-11-26 (UTC)  
**Incident:** P0 Transactional Email Outage (Password Resets, Web Quotations, Supplier Purchase Orders, Mobile Invitations)  
**Affected Workflow:** `Ctt24bIKxmk8XYOJ` (`ACYA - Send Email`)  
**Status:** **Recovered & Hardened** (n8n workflow repaired, backend response validation hardened, unit tests passing, `wood-app-api` deployed, end-to-end verification completed).

---

## 1. Confirmed Root Cause

On **2026-11-11 21:24:16 UTC**, Git commit `bb896829` added PDF attachment routing to `scripts/n8n/acya_send_email.updated.json` and the change was imported into production n8n workflow `Ctt24bIKxmk8XYOJ` at `2026-11-11 21:25:44 UTC`.

All six expressions added across the two new nodes (`Attachment Check` and `Mailgun With Attachment`) were missing the `$json` prefix (characteristic of unescaped `$json` expansion in a double-quoted shell command):
- `Attachment Check` crashed with `Error: invalid syntax` on **every** email (100% failure rate, 9/9 executions from `2026-11-11` through `2026-11-26`), before reaching either `Mailgun` or `Mailgun With Attachment`.
- Because the `Webhook` node uses `responseMode: "responseNode"`, n8n returned **HTTP 200 OK** with an empty body on the unhandled node error, and `N8nEmailService` previously treated any HTTP `2xx` status as `Accepted` (`MessageId: n/a`), masking the outage.

---

## 2. Preflight & Backup Details

Before modifying production state, the active workflow was exported via `n8n export:workflow` and saved outside the active workflow directory:

- **Backup File:** `/home/ubuntu/acya-app/backups/n8n/Ctt24bIKxmk8XYOJ_pre_repair_20261126T200035Z.json` (12 KB)
- **Pre-Repair Metadata:**
  - Workflow ID: `Ctt24bIKxmk8XYOJ` (`ACYA - Send Email`)
  - Active Status: `true`
  - `versionId` / `activeVersionId`: `c93ada06-f72f-40c8-a13e-482dcded6e3e` (`versionCounter = 88`, `updatedAt = 2026-11-11 21:26:14.159+00`)
- **Verified Preserved Credentials (Unmodified):**
  - Mailgun API: `5Yohq69zd17dt4sU` (`Mailgun ACYA`, type `mailgunApi`)
  - Webhook Auth: `AcyaWebhookAuth1` (`ACYA Email Webhook Auth`, type `httpHeaderAuth`)
- **Verified Preserved Structure:** All 9 nodes, node connections, and workflow settings (`executionOrder: v1`, `binaryMode: separate`) preserved intact.

---

## 3. Six Corrected n8n Expressions (+ Response Contract Alignment)

All six malformed expressions were repaired using JSON-safe Python patching (`json.load` / `json.dump`) in both the live workflow `Ctt24bIKxmk8XYOJ` and `scripts/n8n/acya_send_email.updated.json`:

| # | Node | Parameter | Before (Broken) | After (Repaired) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `Attachment Check` | `conditions.conditions[0].leftValue` | `={{.hasAttachment}}` | `={{$json.hasAttachment}}` |
| 2 | `Mailgun With Attachment` | `fromEmail` | `={{.sender}}` | `={{$json.sender}}` |
| 3 | `Mailgun With Attachment` | `toEmail` | `={{.to}}` | `={{$json.to}}` |
| 4 | `Mailgun With Attachment` | `replyTo` | `={{.replyTo}}` | `={{$json.replyTo}}` |
| 5 | `Mailgun With Attachment` | `subject` | `={{.subject}}` | `={{$json.subject}}` |
| 6 | `Mailgun With Attachment` | `html` | `={{.html}}` | `={{$json.html}}` |

**Response Contract Alignment (`Respond Success` node):**
Updated `Respond Success` to explicitly return JSON (`respondWith: "json"`, HTTP `200`):
```json
{
  "success": true,
  "accepted": true,
  "id": "<mailgun-message-id>",
  "messageId": "<mailgun-message-id>",
  "message": "Queued. Thank you."
}
```
This satisfies both `wood-app-api` (`N8nEmailService`) and `admin-elance-back` (`EmailService`).

---

## 4. Production Workflow Verification

After importing and publishing the repaired workflow (`versionId = activeVersionId = 19f3d635-9805-487c-930c-a0fc10fa2d5d`, `versionCounter = 89`, `active = true`) and restarting only the `n8n` container:
- Re-exported live `Ctt24bIKxmk8XYOJ` from `n8n` and programmatically asserted 100% equality against `scripts/n8n/acya_send_email.updated.json` across all `nodes`, `connections`, `credentials`, and `settings`.
- Confirmed `AcyaWebhookAuth1` and `5Yohq69zd17dt4sU` credential bindings remained intact.

---

## 5. Controlled Email Test Results

All controlled tests targeted the test recipient `klabiamine@gmail.com` (no customer/supplier addresses were emailed, and no reset tokens are exposed).

| # | Test Scenario | HTTP Status | n8n Exec ID & Status | Execution Path & Last Node | Mailgun Acceptance (`id` & `message`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Email without attachment (direct webhook) | `200 OK` | `591` — `success` (`finished=t`) | `Webhook → Validate & Render → Router → Attachment Check → Mailgun → Respond Success` | `<20261126200346.53a810ec88b47310@acya.site>` — `Queued. Thank you.` |
| 2 | Email with PDF attachment (direct webhook) | `200 OK` | `592` — `success` (`finished=t`) | `Webhook → Validate & Render → Router → Attachment Check → Mailgun With Attachment → Respond Success` | `<20261126200346.7b39261b7de9fa97@acya.site>` — `Queued. Thank you.` |
| 3 | Password-reset email (pre-deploy E2E via `wood-app-api`) | `200 OK` | `593` — `success` (`finished=t`) | `Webhook → Validate & Render → Router → Attachment Check → Mailgun → Respond Success` | `<20261126200347.56f981e77e63d682@acya.site>` — `Queued. Thank you.` |
| 4 | Customer quotation format (`sender: contact-socofeb`) | `200 OK` | `594` — `success` (`finished=t`) | `Webhook → Validate & Render → Router → Attachment Check → Mailgun → Respond Success` | `<20261126200347.bfd91165cdf87c58@acya.site>` — `Queued. Thank you.` |
| 5 | Supplier purchase-order format (PDF `BonCommande_TEST.pdf`) | `200 OK` | `596` — `success` (`finished=t`) | `Webhook → Validate & Render → Router → Attachment Check → Mailgun With Attachment → Respond Success` | `<20261126200348.8d0efc6491bcbae4@acya.site>` — `Queued. Thank you.` |
| 6 | **Post-deploy** password-reset E2E (hardened `wood-app-api`) | `200 OK` | `601` — `success` (`finished=t`) | `Webhook → Validate & Render → Router → Attachment Check → Mailgun → Respond Success` | `<20261126200739.5616f9c7a286105a@acya.site>` — `Queued. Thank you.` |

### Delivery Status Distinction (Explicit Verification Matrix)

| Delivery Stage | Status | Evidence / Notes |
| :--- | :--- | :--- |
| **Backend dispatch accepted** | **CONFIRMED** | `wood-app-api` logged `Email successfully accepted by n8n ... (MessageId: <20261126200739.5616f9c7a286105a@acya.site>)` and `Password reset email accepted by transport for user ID 1 in tenant socofeb`. |
| **n8n execution successful** | **CONFIRMED** | Executions `591`, `592`, `593`, `594`, `596`, `601` all completed with `status = success`, `finished = t`, `lastNode = Respond Success`. |
| **Mailgun message accepted** | **CONFIRMED** | Mailgun API returned unique `@acya.site` message IDs and `"Queued. Thank you."` for all 6 executions. |
| **Mailgun delivery confirmed** | **NOT INDEPENDENTLY VERIFIED FROM HOST** | Mailgun API credentials are encrypted inside n8n and ERP transactional emails are not registered in backoffice `public.bo_tbl_email_logs` (so Mailgun delivery webhooks to `admin-elance-back` do not record ERP password-reset events). Verify `delivered` (SMTP `250 OK`) status in the Mailgun Dashboard for the message IDs above. |
| **Recipient inbox receipt confirmed** | **PENDING USER CONFIRMATION** | Requires recipient (`klabiamine@gmail.com`) inbox check to confirm receipt of the test messages and password-reset link. |

---

## 6. Backend Hardening Changes

**Modified Files:**
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Mobile/N8nEmailService.cs`
- `wood-app.api/tests/PasswordResetAndEmailSecurityTests.cs`
- `scripts/n8n/acya_send_email.updated.json`

**Hardening Behavior Implemented in `N8nEmailService.DispatchEmailPayloadAsync`:**
- Reads and validates the HTTP 2xx response body as a JSON object (empty or malformed bodies are logged as errors and returned as `EmailDispatchResult.Rejected(...)`).
- Requires explicit `"success": true` in the JSON payload.
- Requires a non-empty Mailgun message identifier from `"messageId"` (with fallback to `"id"`).
- Preserves existing timeout (`OperationCanceledException` → `Unknown`), network (`HttpRequestException` → `Rejected`), and general exception handling.
- Ensures `AppNotificationService.SendEmailNotificationAsync` leaves `AppNotifications.EmailSent = false` and `EmailSentAt = null` whenever dispatch is rejected.
- Preserves `AccountController.ForgotPassword` anti-enumeration behavior (`HTTP 200 OK` with generic message).

**Unit Test Verification:**
- Executed `PasswordResetAndEmailSecurityTests` in `mcr.microsoft.com/dotnet/sdk:7.0`: **33/33 passed, 0 failed, 0 errors** (including 6 new tests `TestA11`–`TestA16` covering `id`-only acceptance, empty body, malformed JSON, missing/false `success`, missing message ID, and `AppNotifications.EmailSent == false`).

---

## 7. Git & Deployment Summary

- **Branch:** `main` (pushed to `origin/main`)
- **Commit Hash:** `8a572c78858386e018a98a61ec67c2c9aa00154c`
- **Commit Message:** `fix(email): repair n8n workflow expressions and harden N8nEmailService response validation`
- **Targeted Deployment:**
  - Rebuilt and recreated **only** `wood-app-api` (`sudo docker compose build --no-cache api && sudo docker compose up -d --no-deps api`).
  - `wood-app-api` status: `Up (healthy)` (image `sha256:ebe0274324a3...`).
  - `n8n` container was restarted once during Phase 2 to reload the published workflow (`Ctt24bIKxmk8XYOJ`).
  - Zero unrelated containers (`elance-app-ui`, `admin-elance-back`, `admin-elance-front`, `postgres-n8n`, `wood-app-postgres`) were restarted or modified. No Docker images or volumes were pruned.

---

## 8. Remaining Risks & Follow-Up Recommendations

1. **Mailgun delivery & inbox verification:** Confirm in the Mailgun Dashboard (and `klabiamine@gmail.com` inbox) that the queued message IDs (`<20261126200346...>` through `<20261126200739...>`) reached `delivered` (`250 OK`) without spam filtering or suppression.
2. **Failed emails during the 2026-11-11 → 2026-11-26 outage window:** Nine executions (`580`–`588`) failed prior to recovery (1 supplier PO, 4 web quote notifications, 1 mobile invitation, 3 password resets). Affected users requesting password resets can simply request a fresh reset link; operations should review whether the supplier PO (`CF-26-0003`), web quotes (`QR-202611-1700`, `QR-202611-9492`), or mobile invitation (`Mansour Construction`) need manual resend.
3. **Observability gap for ERP emails:** Unlike backoffice `welcome` emails, ERP transactional emails sent via `wood-app-api` are not indexed in `public.bo_tbl_email_logs`, so Mailgun delivery/bounce webhooks do not currently correlate back to ERP `AppNotifications`.
4. **Preventing future n8n shell-expansion regressions:** Never use unquoted/double-quoted shell heredocs containing `$json` when scripting n8n workflow JSON updates; always validate exported workflow JSON and run a post-import test execution verifying `status = success` and a real Mailgun `messageId`.
