# ACYA Élancé — Contact Information & Mailgun Update Report

**Date:** 2026-12-16  
**Scope:** Public ACYA Élancé Website (`elance-app.ui`) & Mailgun Inbound Routing  
**Status:** Code Updates Completed & Validated · Mailgun Dashboard Route Pending Manual Operator Execution

---

## 1. Official Contact Information Applied

| Field | Previous Value | New Official Value | Link Format |
| :--- | :--- | :--- | :--- |
| **Phone** | `+216 99 218 866` | **`+216 51 625 352`** | `tel:+21651625352` |
| **Email** | `acya.consulting@gmail.com` | **`elance@acya.site`** | `mailto:elance@acya.site` |
| **Company** | `ACYA Consulting` | **`ACYA Consulting`** | — |
| **Country** | `Tunisie` | **`Tunisie`** | — |

---

## 2. Files Modified (Phase 1 — Public Website & SEO)

| File | Changes Made |
| :--- | :--- |
| `elance-app.ui/src/app/contact/contact-client.tsx` | Replaced email with `elance@acya.site` (`mailto:elance@acya.site`) and phone with `+216 51 625 352` (`tel:+21651625352`). Preserved responsive layout and design. Fixed pre-existing ESLint unescaped apostrophes. |
| `elance-app.ui/src/components/shared/public-footer.tsx` | Replaced footer email (`mailto:elance@acya.site`) and phone (`tel:+21651625352`). Updated "Demander une démo" link from `#` to `/contact`. Fixed pre-existing ESLint unescaped apostrophe. |
| `elance-app.ui/src/app/layout.tsx` | Updated Schema.org JSON-LD `Organization.contactPoint` (`telephone: "+216-51-625-352"`, `email: "elance@acya.site"`, `availableLanguage: ["French", "Arabic", "English"]`). |
| `elance-app.ui/knowledge-base/01-plateforme-elance.md` | Updated official AI assistant contact info (`+216 51 625 352`, `elance@acya.site`, `/contact`). |
| `elance-app.ui/knowledge-base/05-integrations-qwerty-tej.md` | Added official contact details for custom integration inquiries. |
| `elance-app.ui/src/app/chatbot-api/route.ts` | Replaced legacy contact details in system prompt and error fallback messages with `+216 51 625 352` and `elance@acya.site`. |
| `elance-app.ui/src/components/chatbot/ChatWidget.tsx` | Added clickable `tel:+21651625352` and `/contact` demo quick links in the widget footer. |

### Verification of Zero Remaining Outdated Public References
- Verified via repository-wide grep across `elance-app.ui/src/` and `elance-app.ui/knowledge-base/`: **0 occurrences** of `99 218 866`, `99218866`, or `acya.consulting@gmail.com` remain in public source code or knowledge base files.
- Unrelated administrative (`bo-acya-app`), backend tenant APIs (`wood-app.api`), and support-ticket workflows (`support@acya.site`) were **not modified**.

---

## 3. Mailgun Configuration Investigation & Exact Manual Steps (Phase 2)

### 3.1 Investigation Findings
- **DNS MX Verification (`dig +short MX acya.site`):**
  - `10 mxa.mailgun.org.`
  - `10 mxb.mailgun.org.`
  - Confirms `acya.site` inbound mail is actively routed through **Mailgun (US region)**. No DNS/MX changes are needed or recommended.
- **Credential & Access Boundary:**
  - Only `MAILGUN_WEBHOOK_SIGNING_KEY` (used by `admin-elance-back` to validate delivery webhooks) is present in `.env`. No Mailgun Management API key (`MAILGUN_API_KEY`) or Mailgun Dashboard session is available in this workspace environment.
  - No Mailgun credentials are exposed in frontend code.
  - Existing forwarding rules (`contact@acya.site`, `support@acya.site`, `admin@acya.site`) and the `support@acya.site` ticket workflow remain completely untouched.

### 3.2 Exact Manual Mailgun Dashboard Configuration Steps
1. Sign in to the **Mailgun Dashboard** (US region: `https://app.mailgun.com`).
2. In the left navigation, go to **Receiving** → **Routes**.
3. Verify existing routes are intact (do **not** edit or delete `contact@acya.site`, `support@acya.site`, or `admin@acya.site`).
4. Click **Create Route** and configure:
   - **Expression Type:** `Match Recipient`
   - **Recipient:** `elance@acya.site`  
     *(Equivalent expression: `match_recipient("elance@acya.site")`)*
   - **Actions:**
     - Check **Forward** → enter destination: `acya.consulting@gmail.com`
     - Check **Stop** *(prevents fall-through to lower-priority catch-all routes)*
   - **Priority:** Match the priority level of the existing `contact@acya.site` forwarding route (e.g., `0` or `10`).
   - **Description:** `Forward ACYA Elance public contact email to acya.consulting@gmail.com`
5. Click **Create Route**.

### 3.3 Incoming Email Validation Procedure (Required After Dashboard Creation)
1. From an external mailbox (not `acya.consulting@gmail.com`, to avoid Gmail self-send suppression), send a test email to **`elance@acya.site`** with subject `Test routage Mailgun elance@acya.site`.
2. In Mailgun Dashboard → **Sending / Logs** (or **Reporting → Logs**), verify:
   - Inbound `accepted` / `routed` event for `elance@acya.site`
   - Outbound `delivered` event forwarding to `acya.consulting@gmail.com`
3. Confirm the message arrives in the `acya.consulting@gmail.com` inbox (check Spam/All Mail if filtered).
4. Send a quick verification check that `support@acya.site` still routes normally to the support-ticket workflow.

---

## 4. Remaining Limitations
- Mailgun dashboard route creation and live incoming email verification must be executed manually by an operator with Mailgun Dashboard access (no Mailgun Management API key is present in this environment).
- The public Contact page form (`contact-client.tsx` line 82) currently has a static `onSubmit={(e) => e.preventDefault()}` handler (pre-existing behavior); connecting it to an outbound email endpoint was outside Phase 1 scope.
