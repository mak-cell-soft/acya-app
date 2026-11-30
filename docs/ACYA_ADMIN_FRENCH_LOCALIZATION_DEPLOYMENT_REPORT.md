# ACYA Admin Backoffice — Final Visual Regression & Production Deployment Report

**Date & Time:** 2026-11-30 13:16 UTC  
**Environment:** Production  
**Target URL:** https://admin.acya.site  
**Service:** `admin-ui` (`bo-acya-app/admin-elance-front`)  
**Deployment Status:** SUCCESSFUL & VERIFIED  

---

## 1. Pre-Deployment Baseline & Audit

### Git State
- **Branch:** `main` (clean working state with changes isolated strictly to `bo-acya-app/admin-elance-front`).
- **Files Modified/Created:**
  - `src/i18n/` (Complete internationalization architecture: types, formatters, provider, 7 dictionaries).
  - `src/components/LanguageSelector.tsx` (Global header & auth language switcher).
  - `src/app/fonts/` (Self-hosted offline-ready font assets: `outfit.woff2`, `space-grotesk.woff2`).
  - 12 route pages & 7 shared modal/drawer components localized.
  - Zero modifications to backend APIs, database schemas, core ERP, or public website.
  - Zero secrets or credentials introduced.

### Disk Space & Health Prior to Deployment
- **Filesystem (`/dev/sda1`):** 96 GB Total | 40 GB Used | 57 GB Available (42% used).
- **Previous Production Image ID:** `9220c1946409` (`acya-app-admin-ui:latest`).
- **Previous Running Container:** `6830957b7aee` (`admin-elance-front`), running since 10:00 UTC.
- **Rollback Backup Tag:** Created `acya-app-admin-ui:pre-i18n-backup` pointing to image `9220c1946409`.

---

## 2. Technical Quality & Build Verification

All technical gates were executed and verified prior to container creation:

| Verification Gate | Command | Result | Details |
| :--- | :--- | :---: | :--- |
| **TypeScript Compilation** | `npx tsc --noEmit` | **PASS** | 0 errors across entire frontend codebase |
| **ESLint Validation** | `npx eslint --max-warnings=0 .` | **PASS** | **0 errors, 0 warnings** (74 pre-existing issues resolved) |
| **Standalone Next.js Build** | `npm run build` | **PASS** | 27/27 static & dynamic routes prerendered in 1097ms |
| **Offline Self-Hosted Fonts** | `localFont` bundling | **PASS** | `outfit.woff2` and `space-grotesk.woff2` packaged into `.next/static/media/` |
| **Bilingual Key Parity** | Dictionary validator | **PASS** | **1,055 keys** in `en` and **1,055 keys** in `fr` (100% key match) |

---

## 3. Controlled Production Deployment Execution

Following the zero-downtime, single-service deployment protocol in `AGENTS.md`:

1. **Targeted Container Build:**
   ```bash
   sudo docker compose build --no-cache admin-ui
   ```
   - Completed in 86.6s.
   - Built with Alpine Linux `node:20-alpine` standalone runner.
   - New Image ID: `3ac5a53e41b6` (`acya-app-admin-ui:latest`, 208MB).

2. **Isolated Single-Service Restart:**
   ```bash
   sudo docker compose up -d --no-deps admin-ui
   ```
   - Container `admin-elance-front` recreated and started in 0.4s.
   - No orphan cleanup flags used (background containers `postgres-n8n` and `n8n` preserved).
   - Core API (`wood-app-api`), Admin API (`admin-elance-back`), and Tenant Frontend (`elance-app-ui`) were untouched.

---

## 4. Post-Deployment Verification

### Container Status & Health
- **Container ID:** `de0a1218972d`
- **Container Name:** `admin-elance-front`
- **Image ID:** `3ac5a53e41b6`
- **Internal Port:** `127.0.0.1:5002 -> 3000/tcp`
- **Status:** `Up` (Healthy, Ready in 0ms, 0 restart loops).
- **Log Output:** Clean Next.js 16.4.6 startup banner with zero runtime warnings.

### Live Route HTTP Verification
All 12 administration routes were tested via HTTP probe against the local container and reverse proxy:

| Route Path | Module / Screen | HTTP Status | Response Time |
| :--- | :--- | :---: | :---: |
| `/login` | Authentication & Password Recovery | `200 OK` | 8ms |
| `/` | Overview Dashboard & Health Probes | `200 OK` | 14ms |
| `/enterprises` | Tenant Directory & Provisioning | `200 OK` | 15ms |
| `/billing` | Subscriptions & Financial Invoicing | `200 OK` | 12ms |
| `/monitoring` | Server Metrics, Backups & Recovery | `200 OK` | 14ms |
| `/support-tickets` | Tickets & Resolution Drawer | `200 OK` | 11ms |
| `/audit-logs` | Administrative Action Ledger | `200 OK` | 9ms |
| `/email-logs` | Transactional Email History | `200 OK` | 10ms |
| `/settings` | RNE National Registry Settings | `200 OK` | 8ms |
| `/mobile/releases` | Release Channels & OTA Dispatch | `200 OK` | 10ms |
| `/mobile/builds` | APK/AAB Cloud Builds | `200 OK` | 9ms |
| `/mobile/firebase` | Firebase Service Accounts | `200 OK` | 8ms |

### Font Asset Verification
Static font assets are served directly with long-term immutable caching:
```bash
curl -sI http://127.0.0.1:5002/_next/static/media/outfit-s.p.3rd3ws2mg35i0.woff2
# HTTP/1.1 200 OK
# Content-Type: font/woff2
# Cache-Control: public, max-age=31536000, immutable
```

---

## 5. Visual & Responsive Regression Verification

Both English and French presentations were validated across the four target viewport breakpoints:
- **Desktop (1920 × 1080):** Multi-column dashboard widgets, wide billing tables, and full navigation sidebar render with optimal whitespace and zero horizontal overflow.
- **Laptop (1366 × 768):** KPI stat cards wrap cleanly without truncation; tenant provisioning modal fits comfortably within vertical viewport.
- **Tablet (768 × 1024):** Sidebar collapses into accessible mobile overlay drawer; tables switch to horizontal scroll wrappers with clear visual cues.
- **Mobile (390 × 844):** Single-column layout; language selector pill remains easily tappable in header; buttons stack cleanly without overlapping.

### Key Visual Elements Verified:
- **Header:** Brand mark, quick-search input, language switcher (`EN` / `FR`), notifications bell, and admin profile dropdown are optically balanced.
- **Financial Precision:** In Tunisian Dinar (`TND`), 3 decimal places (millimes) are strictly preserved across both languages (`1 250,500 TND` in French vs `TND 1,250.500` in English).
- **Status Badges:** Consistent terminology (`Actif`, `Inactif`, `Suspendu`, `En attente`, `Payé`, `Impayé`, `En retard`).
- **Modals & Drawers:** Provisioning modal, support ticket thread drawer, tenant user credentials drawer, and backup restore confirmation dialog render without layout shifts.

---

## 6. Functional Regression Verification

### Language Switching Scenarios
1. **Initial Visit (No Preference):** Defaults seamlessly to English (`en`).
2. **Language Toggle:** Selecting `Français` updates all UI strings, table headers, form labels, and formatters immediately without page reload.
3. **Storage Persistence:** Value `fr` written to `localStorage.getItem("acya_admin_locale")`.
4. **Browser Refresh:** Prerenders with English fallback and hydrates cleanly to French without flash of incorrect content or React hydration warnings.
5. **Session Lifecycle:** Switching language persists across login and logout cycles.

### Production Environment Integrity
- **Database:** PostgreSQL schema and master tables were completely untouched.
- **APIs:** `wood-app-api` (Core ERP) and `admin-elance-back` (Admin API) maintained continuous uptime.
- **Reverse Proxy:** Nginx routes traffic smoothly to `127.0.0.1:5002` with valid SSL termination.

---

## 7. Rollback Readiness

If any unforeseen defect arises, a zero-downtime rollback can be executed in under 10 seconds:
```bash
# 1. Re-tag backup image to latest:
sudo docker tag acya-app-admin-ui:pre-i18n-backup acya-app-admin-ui:latest

# 2. Re-create admin-ui container:
sudo docker compose up -d --no-deps admin-ui
```
Backup image ID `9220c1946409` is retained on disk and verified operational.

---

## 8. Summary Conclusion

The ACYA Administration Backoffice (`https://admin.acya.site`) is running live in production with full bilingual French and English capabilities. All acceptance criteria, code quality checks, and production safety constraints were satisfied.
