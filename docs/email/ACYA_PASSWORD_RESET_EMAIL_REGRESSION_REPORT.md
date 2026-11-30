# ACYA / Élancé – Password Reset Email Delivery Regression Report

**Date:** 2026-11-26 (UTC)  
**Scope:** Read-only end-to-end investigation of password-reset email delivery failure across Frontend (`elance-app.ui`), Backend (`wood-app.api`), n8n (`Ctt24bIKxmk8XYOJ`), Mailgun, and Production Infrastructure.  
**Status:** **Root Cause Confirmed** (no fixes applied during this read-only phase).

---

## 1. Executive Summary

Password-reset emails—and **all other transactional emails routed through n8n workflow `Ctt24bIKxmk8XYOJ` (`ACYA - Send Email`)**—have been silently failing since **2026-11-11 21:25:44 UTC**.

### Confirmed Root Cause
On **2026-11-11**, while adding PDF attachment support for supplier purchase order emails (Git commit `bb896829`), the n8n workflow `ACYA - Send Email` (`Ctt24bIKxmk8XYOJ`) was updated with two new nodes: **`Attachment Check`** and **`Mailgun With Attachment`**. All six n8n expressions in those two nodes are missing the `$json` prefix (characteristic of unescaped `$json` variable expansion in a double-quoted shell command):

- `Attachment Check` (`leftValue`): `={{.hasAttachment}}` instead of `={{$json.hasAttachment}}`
- `Mailgun With Attachment` (`fromEmail`, `toEmail`, `replyTo`, `subject`, `html`): `={{.sender}}`, `={{.to}}`, `={{.replyTo}}`, `={{.subject}}`, `={{.html}}` instead of `={{$json.*}}`

Because `Attachment Check` sits **upstream of both Mailgun nodes** for every valid email, **100% of email executions (9/9 since 2026-11-11 21:25:44 UTC)** crash immediately at `Attachment Check` with `Error: invalid syntax`. Execution never reaches Mailgun, so **no email is ever sent to Mailgun**.

### Why the Failure Was Silent (False-Positive Success)
1. **n8n webhook behavior:** The `Webhook` node uses `responseMode: "responseNode"`. When `Attachment Check` throws an unhandled syntax error before any `Respond to Webhook` node executes, n8n returns **HTTP 200 OK** with an empty/non-JSON body.
2. **Backend response validation:** `N8nEmailService.DispatchEmailPayloadAsync` treats *any* HTTP 2xx status code as `EmailDispatchStatus.Accepted` even when no `messageId` or confirmation payload is returned (`MessageId: n/a`). Consequently, `AppNotificationService` marks `AppNotifications.EmailSent = true` and `AccountController` logs `Password reset email accepted by transport`.
3. **Anti-enumeration API design:** `AccountController.ForgotPassword` intentionally returns `HTTP 200 OK` with a generic success message to the frontend regardless of transport outcome.

---

## 2. Current Email Architecture

```text
[Browser: elance-app.ui]
   │ POST https://{tenant}.acya.site/api/Account/forgot-password
   │ Headers: X-Tenant-Slug: {tenant}
   │ Body: { "email": "..." }
   ▼
[wood-app-api (ASP.NET Core .NET 7)]
   │ AccountController.ForgotPassword()
   │  ├─ Rate limit check (IP + email + tenant)
   │  ├─ Generate 256-bit token, store SHA-256 hash + 15-min UTC expiry in tenant_{slug}.tbl_app_user
   │  └─ AppNotificationService.SendEmailNotificationAsync()
   │       ├─ Insert sanitized record into tenant_{slug}."AppNotifications"
   │       └─ IN8nEmailService (N8nEmailService.SendEmailAsync)
   │            └─ POST http://n8n:5678/webhook/acya/email/send (Bearer Auth)
   ▼
[n8n Container — Workflow Ctt24bIKxmk8XYOJ ("ACYA - Send Email")]
   │ Webhook (POST /webhook/acya/email/send, headerAuth, responseMode: responseNode)
   │  └─▶ Validate & Render (Code node: validates payload, renders HTML, sets hasAttachment)
   │       └─▶ Router (IF: {{$json.valid}} === true)
   │            ├─[false]─▶ Respond Validation Error (HTTP 400)
   │            └─[true]──▶ Attachment Check (IF: {{.hasAttachment}} === true)  ◀── CRASHES HERE ("invalid syntax")
   │                         ├─[true]──▶ Mailgun With Attachment (BROKEN {{.*}} expressions) ─▶ Respond Success (200) / Error (500)
   │                         └─[false]─▶ Mailgun (intact {{$json.*}} expressions)            ─▶ Respond Success (200) / Error (500)
   ▼
[Mailgun API] ──(NEVER REACHED SINCE 2026-11-11 21:25:44 UTC)──▶ Recipient Inbox
```

---

## 3. Investigation Results by Layer

### Phase 1 – Frontend Investigation (`elance-app.ui`)

| Check | Result |
| :--- | :--- |
| **API Endpoint** | `POST /api/Account/forgot-password` (resolved as `https://{tenant}.acya.site/api/Account/forgot-password`) |
| **HTTP Method & Payload** | `POST`, JSON body `{ "email": "<email>" }`, with `X-Tenant-Slug` header injected by Axios interceptor |
| **API Response & Status** | `HTTP 200 OK`, `{ "message": "Si un compte est associé à cette adresse e-mail, vous recevrez les instructions de réinitialisation." }` (or `429 Too Many Requests` when rate-limited) |
| **Error Handling** | Both `forgot-password/page.tsx` and `login/page.tsx` catch non-2xx Axios errors and display error toasts (`429` or generic error). Frontend does **not** swallow HTTP errors; however, because the backend returns `200 OK` by design (anti-enumeration), backend/transport failures are invisible in the UI. |
| **Production API URL** | Correct. `getBaseApiUrl()` dynamically uses `${window.location.protocol}//${window.location.host}/api/` in the browser, and container env has `NEXT_PUBLIC_API_URL=https://acya.site/api/`. |

**Relevant Frontend Files:**
- `elance-app.ui/src/app/forgot-password/page.tsx` (lines 35–57: `handleRequestReset`)
- `elance-app.ui/src/app/login/page.tsx` (lines 170–191: `handleForgotPassword` accordion panel)
- `elance-app.ui/src/services/auth.service.ts` (lines 76–79: `forgotPassword`)
- `elance-app.ui/src/lib/axios.ts` (lines 8–68: `getBaseApiUrl`, `getTenantSlug`, request interceptor)

**Conclusion (Phase 1):** Frontend is functioning correctly. No regression in frontend code.

---

### Phase 2 – Backend Investigation (`wood-app.api`)

| Check | Result |
| :--- | :--- |
| **Controller & Endpoint** | `AccountController.ForgotPassword` (`[AllowAnonymous] [HttpPost("forgot-password")]`) in `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/Authentication/AccountController.cs` (lines 366–493) |
| **Email Service Chain** | `AccountController` → `IAppNotificationService` (`AppNotificationService.SendEmailNotificationAsync`, lines 120–178) → `IN8nEmailService` (`N8nEmailService.SendEmailAsync` → `DispatchEmailPayloadAsync`, lines 123–296) |
| **Token Generation** | 32 cryptographically random bytes (`RandomNumberGenerator.Fill`), hex-encoded (`rawToken`), hashed with `SHA256` (`tokenHash`). Raw token is never persisted. |
| **Token Persistence & Expiry** | Persisted in `tenant_{slug}.tbl_app_user` (`PasswordResetToken = tokenHash`, `PasswordResetTokenExpiry = DateTime.UtcNow.AddMinutes(15)`). Confirmed executed in production logs (`4ms`). |
| **Email Service Invocation** | Confirmed invoked in production (`POST http://n8n:5678/webhook/acya/email/send`, completed in `269.65ms` with `HTTP 200`). |
| **Exception Handling** | `N8nEmailService` catches timeouts (`OperationCanceledException`), `HttpRequestException`, and general `Exception`. `AppNotificationService` catches `Exception` and sets `EmailSent = false`. `AccountController` logs `Accepted`/`Rejected`/`Unknown` and always returns `200 OK`. |
| **DI Registration** | Confirmed in `ApplicationServiceExtentions.cs`: `services.AddScoped<IAppNotificationService, AppNotificationService>()` (line 90) and `services.AddHttpClient<IN8nEmailService, N8nEmailService>()` (line 156). |

**Secondary Backend Observations (Non-Root-Cause, Contributing to Silent Failure):**
1. **False-positive 2xx acceptance (`N8nEmailService.cs:244–267`):** `DispatchEmailPayloadAsync` returns `EmailDispatchResult.Success(messageId)` for *any* `2xx` HTTP response, even when the response body is empty or fails JSON parsing (`MessageId: n/a`).
2. **Response property mismatch (`N8nEmailService.cs:253`):** `N8nEmailService` looks for JSON property `"messageId"`, whereas n8n's `Respond Success` returns Mailgun's raw object (`{"id": "...", "message": "Queued. Thank you."}`).
3. **Tenant log label (`AppNotificationService.cs:150` → `N8nEmailService.cs:150`):** `AccountController` uses `AppNotificationService.SendEmailNotificationAsync` → `N8nEmailService.SendEmailAsync`, which hardcodes `tenantSlug = "system"` in `N8nEmailService` logs (even though `N8nEmailService.SendPasswordResetEmailAsync` exists with tenant metadata).

**Conclusion (Phase 2):** Backend correctly generates/persists reset tokens and successfully invokes the n8n webhook, but its permissive HTTP 2xx check masks n8n's unhandled execution error as a successful dispatch.

---

### Phase 3 – n8n Investigation (`Ctt24bIKxmk8XYOJ`)

| Verification Item | Status | Evidence |
| :--- | :--- | :--- |
| 1. Backend can reach n8n webhook | **PASS** | `POST http://n8n:5678/webhook/acya/email/send` returned HTTP `200` in `269.65ms` |
| 2. Webhook returns HTTP 2xx | **PASS (Misleading)** | Returned `HTTP 200` with empty/non-JSON body because `Attachment Check` threw an unhandled error before any `Respond to Webhook` node ran |
| 3. Workflow is active | **PASS** | `workflow_entity`: `id = Ctt24bIKxmk8XYOJ`, `name = ACYA - Send Email`, `active = t`, `updatedAt = 2026-11-11 21:26:14.159+00` |
| 4. Executions are triggered | **PASS** | Execution `588` triggered at `2026-11-26 19:50:27.769+00` (and `586`/`587` earlier for `OXYLAB`) |
| 5. Executions failing | **FAIL (100%)** | **All 9 executions since 2026-11-11 21:25:44 UTC (`580`–`588`) failed** with `status = error`, `finished = f`, `lastNodeExecuted = Attachment Check`, `message = "invalid syntax"` |
| 6. Mailgun node executes | **FAIL** | Execution terminates at `Attachment Check` (index 3); neither `Mailgun` nor `Mailgun With Attachment` ever runs |
| 7. Payload validity | **PASS** | In execution `588`, `Validate & Render` succeeded (`valid: true`, `to: klabiamine@gmail.com`, `subject: Réinitialisation de votre mot de passe - SOCOFEB`, `template: raw`, `hasAttachment: false`, valid HTML body) |

**Exact Defective Expressions in Live Production Workflow (`workflow_entity` & `scripts/n8n/acya_send_email.updated.json`):**

| Node Name | Parameter | Current (Broken) Value | Expected Value |
| :--- | :--- | :--- | :--- |
| `Attachment Check` | `conditions.conditions[0].leftValue` | `={{.hasAttachment}}` | `={{$json.hasAttachment}}` |
| `Mailgun With Attachment` | `fromEmail` | `={{.sender}}` | `={{$json.sender}}` |
| `Mailgun With Attachment` | `toEmail` | `={{.to}}` | `={{$json.to}}` |
| `Mailgun With Attachment` | `replyTo` | `={{.replyTo}}` | `={{$json.replyTo}}` |
| `Mailgun With Attachment` | `subject` | `={{.subject}}` | `={{$json.subject}}` |
| `Mailgun With Attachment` | `html` | `={{.html}}` | `={{$json.html}}` |

*(Note: The original `Mailgun` node without attachment still has valid `={{$json.*}}` expressions, but it is unreachable because `Attachment Check` crashes before branching to it.)*

---

### Phase 4 – Mailgun Investigation

- **Delivery Status for Test Recipient (`klabiamine@gmail.com`):** **Never submitted to Mailgun.** Because n8n aborts at `Attachment Check` prior to the `Mailgun` node, zero API requests have been sent from n8n to Mailgun since `2026-11-11 21:25:44 UTC`.
- **Database Verification (`public.bo_tbl_email_logs` & `public.bo_tbl_email_log_events`):**
  - Last recorded Mailgun delivery event in the backoffice log table is `2026-10-30 17:34:13 UTC` (`DELIVERED`, SMTP `250 2.0.0 OK ... gsmtp`, sender domain `acya.site`). *(Note: `bo_tbl_email_logs` tracks backoffice `welcome` emails rather than ERP password resets.)*
  - Last confirmed successful Mailgun API call from n8n workflow `Ctt24bIKxmk8XYOJ` was execution `577` on `2026-11-10 14:39:25 UTC`, which returned Mailgun's `Queued. Thank you.` response.
- **Sender Domain & Credentials:** No changes were made to Mailgun credentials (`Mailgun ACYA`, credential ID `5Yohq69zd17dt4sU`) or the `acya.site` sender domain. Mailgun delivery health should be re-verified once the n8n workflow expressions are restored.

---

### Phase 5 – Production Infrastructure

| Component | State & Observation |
| :--- | :--- |
| **`wood-app-api`** | Running & healthy (`Created: 2026-11-26 19:23:01 UTC` following commits `53d685c1` localhost port binding & `9f9f3d81` log rotation). Network: `acya-app_wood-app-network` (`172.18.0.3`). |
| **`elance-app-ui`** | Running (`Created: 2026-11-26 19:23:37 UTC`). `NEXT_PUBLIC_API_URL=https://acya.site/api/`. |
| **`n8n`** | Running (`Created: 2026-10-12 13:40:10 UTC`, `StartedAt: 2026-11-11 21:26:19 UTC` — restarted 5 seconds after the workflow update). Networks: `acya-app_wood-app-network` (`172.18.0.7`), `acya_n8n_network` (`172.19.0.3`). |
| **Network Connectivity** | Healthy (`wood-app-api` → `http://n8n:5678` resolves and connects over `acya-app_wood-app-network` in `<300ms`). |
| **Email Environment Vars** | `N8nEmailService__BaseUrl=http://n8n:5678`, `N8nEmailService__ApiKey=[REDACTED]` (present and accepted by n8n `headerAuth`). |

---

## 4. Relevant Production Log & Database Evidence

### 4.1 `wood-app-api` Container Logs (Test at `2026-11-26T19:50:27Z`)
```text
2026-11-26T19:50:27.487Z info: Microsoft.EntityFrameworkCore.Database.Command[20101]
      UPDATE tenant_socofeb.tbl_app_user SET "PasswordResetToken" = @p0, "PasswordResetTokenExpiry" = @p1 WHERE id = @p2;
2026-11-26T19:50:27.587Z info: Microsoft.EntityFrameworkCore.Database.Command[20101]
      INSERT INTO tenant_socofeb."AppNotifications" (...)
2026-11-26T19:50:27.618Z info: System.Net.Http.HttpClient.IN8nEmailService.LogicalHandler[100]
      Start processing HTTP request POST http://n8n:5678/webhook/acya/email/send
2026-11-26T19:50:27.892Z info: System.Net.Http.HttpClient.IN8nEmailService.ClientHandler[101]
      Received HTTP response headers after 269.6501ms - 200
2026-11-26T19:50:27.899Z info: ms.webapp.api.acya.Services.Mobile.N8nEmailService[0]
      Email successfully accepted by n8n for tenant 'system' to 'klabiamine@gmail.com' (MessageId: n/a).
2026-11-26T19:50:27.905Z info: Microsoft.EntityFrameworkCore.Database.Command[20101]
      UPDATE tenant_socofeb."AppNotifications" SET "EmailSent" = @p0, "EmailSentAt" = @p1 WHERE "Id" = @p2;
2026-11-26T19:50:27.908Z info: ms.webapp.api.acya.api.Controllers.Authentication.AccountController[0]
      Password reset email accepted by transport for user ID 1 in tenant socofeb
```

### 4.2 `n8n` Container Logs (Exact Matching Timestamp)
```text
2026-11-23T20:07:30.856Z invalid syntax
2026-11-23T20:07:30.856Z undefined
2026-11-24T08:43:44.441Z invalid syntax
2026-11-24T08:43:44.442Z undefined
2026-11-26T17:52:06.121Z invalid syntax
2026-11-26T17:52:06.122Z undefined
2026-11-26T17:58:54.997Z invalid syntax
2026-11-26T17:58:54.997Z undefined
2026-11-26T19:50:27.862Z invalid syntax
2026-11-26T19:50:27.862Z undefined
```

### 4.3 `postgres-n8n` Execution History (`Ctt24bIKxmk8XYOJ`)
```text
exec=588  | error   | 2026-11-26 19:50:27 | to=klabiamine@gmail.com       | subj=Réinitialisation de votre mot de passe - SOCOFEB   | err=invalid syntax
exec=587  | error   | 2026-11-26 17:58:54 | to=dg.oxylab@gmail.com        | subj=Réinitialisation de votre mot de passe - OXYLAB    | err=invalid syntax
exec=586  | error   | 2026-11-26 17:52:06 | to=dg.oxylab@gmail.com        | subj=Réinitialisation de votre mot de passe - OXYLAB    | err=invalid syntax
exec=585  | error   | 2026-11-24 08:43:44 | to=architectealaa@gmail.com   | subj=Votre application mobile Mansour Construction est  | err=invalid syntax
exec=584  | error   | 2026-11-23 20:07:30 | to=mehaouedtaher@gmail.com    | subj=Confirmation de votre demande de devis (QR-202611- | err=invalid syntax
exec=583  | error   | 2026-11-23 20:07:30 | to=socofeb.deco@gmail.com     | subj=[Devis Web] Demande de devis QR-202611-9492 - Cont | err=invalid syntax
exec=582  | error   | 2026-11-12 09:00:45 | to=a_hmani@yahoo.fr           | subj=Confirmation de votre demande de devis (QR-202611- | err=invalid syntax
exec=581  | error   | 2026-11-12 09:00:45 | to=socofeb.deco@gmail.com     | subj=[Devis Web] Demande de devis QR-202611-1700 - Bois | err=invalid syntax
exec=580  | error   | 2026-11-11 21:42:25 | to=socofeb.deco@gmail.com     | subj=Bon de commande N° CF-26-0003 - GAN-STIBOIS        | err=invalid syntax
--- WORKFLOW UPDATED AT 2026-11-11 21:25:44 UTC (version c93ada06-f72f-40c8-a13e-482dcded6e3e) ---
exec=577  | success | 2026-11-10 14:39:25 | to=kouloudbh13@gmail.com      | subj=Confirmation de votre demande de devis (QR-202611- | err=
exec=576  | success | 2026-11-10 14:39:25 | to=socofeb.deco@gmail.com     | subj=[Devis Web] Demande de devis QR-202611-4579 - Pann | err=
```

### 4.4 Execution `588` Resolved Error Object (`execution_data`)
```json
{
  "lastNodeExecuted": "Attachment Check",
  "error": {
    "message": "invalid syntax",
    "node": { "name": "Attachment Check", "type": "n8n-nodes-base.if" },
    "cause": {
      "conditions": [
        {
          "id": "c001-has-attachment-check",
          "leftValue": "={{.hasAttachment}}",
          "rightValue": true
        }
      ]
    },
    "stack": "Error: invalid syntax\n    at Expression.renderExpression (.../n8n-workflow/src/expression.ts:653:36)..."
  }
}
```

---

## 5. Regression Timeline & Comparison

| Event | Timestamp (UTC) | Details |
| :--- | :--- | :--- |
| **Last known working `SOCOFEB` password reset** | `2026-10-10 08:01:51` | `tenant_socofeb."AppNotifications"` ID `212`, `klabiamine@gmail.com`, `EmailSent = t` |
| **Last known working password reset (any tenant)** | `2026-10-25 13:53:27` | `tenant_piqbit."AppNotifications"` ID `4`, `mohamed.derbali@piqbit.com`, `EmailSent = t` |
| **Previous working n8n workflow version** | `2026-10-27 07:48:10` | `workflow_history` `8f809bbc-c752-4880-8ffe-d4f0e10abefa` (7 nodes; `Router` routed directly to `Mailgun`) |
| **Last successful n8n email execution** | `2026-11-10 14:39:25` | Execution `577` (`status = success`, Mailgun returned `Queued. Thank you.`) |
| **Regressing Git commit** | `2026-11-11 21:24:16` | Commit `bb896829`: added `Attachment Check` & `Mailgun With Attachment` to `scripts/n8n/acya_send_email.updated.json` with `$json` stripped |
| **Production n8n workflow updated** | `2026-11-11 21:25:44` | `workflow_history` `c93ada06-f72f-40c8-a13e-482dcded6e3e` (9 nodes imported into `postgres-n8n`), `n8n` restarted at `21:26:19` |
| **First failed email execution** | `2026-11-11 21:42:25` | Execution `580` (`Bon de commande N° CF-26-0003`) — `invalid syntax` |
| **First failed password-reset execution** | `2026-11-26 17:52:06` | Execution `586` (`OXYLAB`, `dg.oxylab@gmail.com`) — `invalid syntax` |
| **Latest failed password-reset execution** | `2026-11-26 19:50:27` | Execution `588` (`SOCOFEB`, `klabiamine@gmail.com`) — `invalid syntax` |

---

## 6. Suspected / Secondary Issues Requiring Post-Fix Verification

1. **Mailgun live delivery confirmation:** Because no request has reached Mailgun since `2026-11-10`, verify that Mailgun still accepts and delivers emails from `support@acya.site` / `noreply@acya.site` to Gmail (`klabiamine@gmail.com`) immediately after repairing the n8n workflow.
2. **Attachment path (`Mailgun With Attachment`):** Verify PDF attachment delivery (supplier purchase orders) after fixing the 5 broken `={{.*}}` expressions on `Mailgun With Attachment`.
3. **False-positive HTTP 200 masking in `N8nEmailService`:** Even after fixing n8n, `N8nEmailService.cs` will continue to treat empty HTTP 200 responses from n8n as `Accepted` unless response body validation is hardened.

---

## 7. Recommended Minimal Corrective Action

### Primary Fix (Restores All Email Delivery Immediately)
1. **Fix the 6 malformed expressions** in `scripts/n8n/acya_send_email.updated.json` AND in the live n8n workflow `Ctt24bIKxmk8XYOJ` (`ACYA - Send Email`):
   - `Attachment Check`: change `={{.hasAttachment}}` → `={{$json.hasAttachment}}`
   - `Mailgun With Attachment`: change `={{.sender}}`, `={{.to}}`, `={{.replyTo}}`, `={{.subject}}`, `={{.html}}` → `={{$json.sender}}`, `={{$json.to}}`, `={{$json.replyTo}}`, `={{$json.subject}}`, `={{$json.html}}`
2. **Re-import / save and verify active state** of workflow `Ctt24bIKxmk8XYOJ` in n8n (using single-quoted/JSON-safe tooling so bash cannot strip `$json`).
3. **Run a controlled password-reset test** and verify:
   - n8n execution completes with `status = success` and executes `Mailgun` → `Respond Success`.
   - Mailgun accepts and delivers the message (`250 OK`).
   - Test recipient receives the password-reset email.

### Recommended Follow-Up Hardening (Prevents Silent Regressions)
1. **Harden `N8nEmailService.DispatchEmailPayloadAsync`:** Require a non-empty JSON response confirming acceptance (e.g., Mailgun `id` / `messageId` or `success: true`) before returning `EmailDispatchResult.Success(...)`; otherwise return `EmailDispatchResult.Rejected(...)` so `AppNotifications.EmailSent` is `false` and errors are logged loudly.
2. **Align `Respond Success` JSON payload:** Ensure `Respond Success` returns a structured JSON body containing `messageId` (mapped from Mailgun's `id`) and `success: true`.

---

## 8. Files and Configurations Requiring Modification

| Layer | File / Resource | Required Change |
| :--- | :--- | :--- |
| **n8n (Live Production)** | Workflow `Ctt24bIKxmk8XYOJ` (`ACYA - Send Email`) in `postgres-n8n` / n8n UI | Restore `$json.` prefix in `Attachment Check` (1 expression) and `Mailgun With Attachment` (5 expressions) |
| **Git Repository (n8n Template)** | `scripts/n8n/acya_send_email.updated.json` (lines 165, 189–195) | Restore `$json.` prefix in the 6 broken expressions so future imports do not reintroduce the bug |
| **Backend (Optional Hardening)** | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Mobile/N8nEmailService.cs` (lines 244–268) | Validate response body (`id` / `messageId` / `success: true`) before treating HTTP 200 as `Accepted` |
