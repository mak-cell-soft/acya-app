# ACYA — Technical SEO Audit & `robots.txt` Optimization Report

**Date:** 2026-12-16  
**Target Property:** `https://acya.site`  
**Branch:** `fix/settings-excel-export-401`  
**Code Commit SHA:** `747a684d115617fad84a224e6c4e5e0d5d2c05c0` (`747a684d`)  
**Deployed Service:** `elance-app-ui` (`acya-elance-app-ui:latest`, Image ID `1e0cb96e41bd`)  
**Rollback Image Preserved:** `acya-elance-app-ui:rollback-20261216` (`f270754279b4`)

---

## 1. Executive Summary & Initial Findings

Google Search Console reported:

- `/sitemap.xml`: **Successful**, **5 discovered pages**.
- `/robots.txt`: **1 error**, **0 discovered pages** (submitted under the **Sitemaps** section).

Investigation across `elance-app.ui`, live production HTTP responses, and `/etc/nginx/sites-available/default` established:

1. **Primary Root Cause of GSC `/robots.txt` Error:** `/robots.txt` was submitted inside Google Search Console's **Sitemaps** section. GSC Sitemaps expects an XML sitemap (`<urlset>` / `<sitemapindex>`), RSS/Atom feed, or plain-text URL list — never a Robots Exclusion Protocol file. Submitting `robots.txt` as a sitemap always yields a parse error (`1 error, 0 discovered pages`) even when `https://acya.site/robots.txt` is healthy and returns HTTP 200.
2. **Sitemap Count (5 pages) Is Accurate:** `https://acya.site` currently has exactly 5 public, canonical, indexable pages. The `/sur-mesure` route does **not** exist in the codebase and returns HTTP 404 (the only reference to "sur-mesure" is CTA button copy on the pricing section linking to `/contact`). No pages were invented.
3. **Verified Technical SEO Defects Fixed:**
   - `/privacy` and `/mentions-legales` were inheriting the root canonical (`https://acya.site`) and `og:url` from `src/app/layout.tsx`, and had duplicated brand suffixes in `<title>` (`... | Élancé | Élancé by ACYA`).
   - `/mobile-app` (an authenticated tenant portal route) lacked a `layout.tsx` with `robots: { index: false, follow: false }`, causing SSR HTML to output `<meta name="robots" content="index, follow"/>`.
   - `src/app/robots.ts` emitted a non-standard `Host: https://acya.site` directive (outside RFC 9309), omitted `/chatbot-api` from `Disallow`, and had redundant `/api/print-locale` alongside `/api/`.
4. **Contact Details Consistency Verified:** Official ACYA contact details (`elance@acya.site`, `+216 51 625 352`) are consistent across `src/app/layout.tsx` (Organization JSON-LD `ContactPoint`), `src/app/contact/contact-client.tsx`, `src/components/shared/public-footer.tsx`, `src/app/chatbot-api/route.ts`, and `src/components/chatbot/ChatWidget.tsx`.
5. **Non-Blocking Infrastructure Observations (Nginx, not modified during this frontend-only deployment):**
   - `/etc/nginx/sites-available/default` uses `add_header Content-Type` and `add_header Cache-Control` inside `location = /robots.txt` and `location = /sitemap.xml` on top of Next.js's own headers, resulting in duplicate `content-type` and `cache-control` headers.
   - `https://www.acya.site/` returns HTTP 200 instead of a 301 redirect to `https://acya.site/` (currently mitigated by `<link rel="canonical" href="https://acya.site"/>`).

---

## 2. Root Cause of the `/robots.txt` Error

| Layer | Finding |
| :--- | :--- |
| **GSC Submission** | `/robots.txt` was mistakenly submitted under **Indexing → Sitemaps**. Google's sitemap parser rejected the Robots Exclusion Protocol syntax (`User-Agent:`, `Allow:`, `Disallow:`, `Sitemap:`) as invalid sitemap XML, producing `1 error, 0 discovered pages`. |
| **Next.js Route Generation** | Only dynamic App Router files exist (`src/app/robots.ts` and `src/app/sitemap.ts`). No conflicting static `public/robots.txt`, `src/app/robots.txt`, `public/sitemap.xml`, or `src/app/sitemap.xml` files exist. No Next.js `middleware.ts` or `proxy.ts` interferes with these routes. |
| **Live HTTP Status** | Both `https://acya.site/robots.txt` and `https://acya.site/sitemap.xml` return `HTTP/2 200`. |

---

## 3. Source Files Inspected

- `elance-app.ui/src/app/robots.ts`
- `elance-app.ui/src/app/sitemap.ts`
- `elance-app.ui/next.config.ts`
- `elance-app.ui/src/app/layout.tsx`
- `elance-app.ui/src/app/page.tsx`
- `elance-app.ui/src/app/contact/page.tsx`
- `elance-app.ui/src/app/contact/contact-client.tsx`
- `elance-app.ui/src/app/solutions/gestion-chantier/page.tsx`
- `elance-app.ui/src/app/privacy/page.tsx`
- `elance-app.ui/src/app/mentions-legales/page.tsx`
- `elance-app.ui/src/app/enterprise-registration/layout.tsx`
- `elance-app.ui/src/app/mobile-app/page.tsx`
- `elance-app.ui/src/components/shared/public-navbar.tsx`
- `elance-app.ui/src/components/shared/public-footer.tsx`
- `elance-app.ui/Dockerfile`
- `docker-compose.yml`
- `/etc/nginx/sites-available/default` (read-only inspection)

---

## 4. Changes Implemented

| File | Change |
| :--- | :--- |
| `elance-app.ui/src/app/robots.ts` | Simplified `allow` to `'/'`; added `/chatbot-api` to `disallow`; removed redundant `/api/print-locale` (covered by `/api/`); removed non-standard `host: siteUrl` directive for strict RFC 9309 compliance; kept `Sitemap: https://acya.site/sitemap.xml`. |
| `elance-app.ui/src/app/privacy/page.tsx` | Typed `metadata` with `Metadata`; fixed `<title>` to avoid duplicate brand suffix (`Politique de Confidentialité \| Élancé by ACYA`); added self-referencing canonical (`https://acya.site/privacy`) and `openGraph.url`; escaped JSX apostrophes (`&apos;`) to clear ESLint errors. |
| `elance-app.ui/src/app/mentions-legales/page.tsx` | Typed `metadata` with `Metadata`; fixed `<title>` to avoid duplicate brand suffix (`Mentions Légales \| Élancé by ACYA`); added self-referencing canonical (`https://acya.site/mentions-legales`) and `openGraph.url`; escaped JSX apostrophes (`&apos;`) to clear ESLint errors. |
| `elance-app.ui/src/app/mobile-app/layout.tsx` | Added `metadata` with `robots: { index: false, follow: false }` so the authenticated mobile portal matches all other private routes. |
| `elance-app.ui/src/app/__tests__/seo-routes.test.ts` | Added 4 Vitest unit tests verifying `robots()`, `sitemap()`, legal page canonicals/titles, and `/mobile-app` `noindex, nofollow`. |

`elance-app.ui/src/app/sitemap.ts` required **no changes** — it already outputs valid Sitemap 0.9 XML containing only the 5 canonical, HTTPS, indexable public URLs.

---

## 5. Sitemap URL Inventory

All 5 URLs in `https://acya.site/sitemap.xml` are HTTPS, canonical, public, indexable, free of query parameters, and return HTTP 200:

| # | URL | ChangeFreq | Priority | Canonical Verified | Robots Meta |
| :-: | :--- | :--- | :-: | :-: | :--- |
| 1 | `https://acya.site` | `weekly` | `1` | `https://acya.site` | `index, follow` |
| 2 | `https://acya.site/solutions/gestion-chantier` | `monthly` | `0.95` | `https://acya.site/solutions/gestion-chantier` | `index, follow` |
| 3 | `https://acya.site/contact` | `monthly` | `0.7` | `https://acya.site/contact` | `index, follow` |
| 4 | `https://acya.site/privacy` | `yearly` | `0.3` | `https://acya.site/privacy` | `index, follow` |
| 5 | `https://acya.site/mentions-legales` | `yearly` | `0.3` | `https://acya.site/mentions-legales` | `index, follow` |

### Excluded / Non-Public / Non-Existent Routes Checked

- `https://acya.site/sur-mesure` → **HTTP 404** (route does not exist; intentionally excluded).
- `https://acya.site/enterprise-registration` → **HTTP 200**, `noindex, nofollow` (intentionally excluded from sitemap; kept crawlable in `robots.txt` so Googlebot can observe `noindex`).
- `https://acya.site/mobile-app` → **HTTP 200**, `noindex, nofollow` (now enforced via `mobile-app/layout.tsx` and disallowed in `robots.txt`).
- Authenticated ERP routes (`/dashboard`, `/sales`, `/purchases`, `/stock`, `/inventory`, `/chantiers`, `/production`, `/accounting`, `/analytics`, `/settings`, `/team`, `/vehicles`, `/articles`, `/customers`, `/suppliers`, `/login`, `/forgot-password`, `/suspended`, `/tenant-not-found`) → all marked `noindex, nofollow` and disallowed in `robots.txt`.
- Internal API endpoints (`/api/`, `/chatbot-api`) → disallowed in `robots.txt`.

---

## 6. Production HTTP & XML Validation (Post-Deployment)

### `https://acya.site/robots.txt`

- **HTTP Status:** `HTTP/2 200`
- **Body:**

```text
User-Agent: *
Allow: /
Disallow: /dashboard
Disallow: /chantiers
Disallow: /articles
Disallow: /customers
Disallow: /suppliers
Disallow: /purchases
Disallow: /sales
Disallow: /stock
Disallow: /inventory
Disallow: /production
Disallow: /analytics
Disallow: /accounting
Disallow: /settings
Disallow: /team
Disallow: /vehicles
Disallow: /login
Disallow: /forgot-password
Disallow: /suspended
Disallow: /tenant-not-found
Disallow: /mobile-app
Disallow: /api/
Disallow: /chatbot-api

Sitemap: https://acya.site/sitemap.xml
```

### `https://acya.site/sitemap.xml`

- **HTTP Status:** `HTTP/2 200`
- **XML Well-Formedness Check (`xml.etree.ElementTree`):** `VALID XML, URL count: 5`
- **Lastmod:** `2026-12-16T08:40:38.529Z` (valid ISO 8601 W3C datetime)

### Public & Private Page Live Verification

| URL | HTTP Status | Title | Canonical | Robots Meta |
| :--- | :-: | :--- | :--- | :--- |
| `https://acya.site/` | `200` | `Élancé ERP Tunisie \| Gestion BTP, Production & Chantiers` | `https://acya.site` | `index, follow` |
| `https://acya.site/contact` | `200` | `Contact — Demandez une démo de l'ERP Élancé \| Élancé by ACYA` | `https://acya.site/contact` | `index, follow` |
| `https://acya.site/solutions/gestion-chantier` | `200` | `Logiciel de gestion de chantier pour entreprises du bois et BTP \| Élancé by ACYA` | `https://acya.site/solutions/gestion-chantier` | `index, follow` |
| `https://acya.site/privacy` | `200` | `Politique de Confidentialité \| Élancé by ACYA` | `https://acya.site/privacy` | `index, follow` |
| `https://acya.site/mentions-legales` | `200` | `Mentions Légales \| Élancé by ACYA` | `https://acya.site/mentions-legales` | `index, follow` |
| `https://acya.site/mobile-app` | `200` | `Élancé ERP Tunisie \| Solution BTP, Chantiers & Production` | `https://acya.site` | `noindex, nofollow` |
| `https://acya.site/enterprise-registration` | `200` | `Élancé ERP Tunisie \| Solution BTP, Chantiers & Production` | `https://acya.site` | `noindex, nofollow` |
| `https://acya.site/sur-mesure` | `404` | Not Found | — | — |
| `http://acya.site/` | `301` | Redirects to `https://acya.site/` | — | — |

---

## 7. Test & Build Results

| Check | Command | Result |
| :--- | :--- | :--- |
| **TypeScript Validation** | `cd elance-app.ui && npm run typecheck` | **PASS** (0 errors) |
| **ESLint (Modified & New Files)** | `npx eslint src/app/robots.ts src/app/sitemap.ts src/app/privacy/page.tsx src/app/mentions-legales/page.tsx src/app/mobile-app/layout.tsx src/app/__tests__/seo-routes.test.ts` | **PASS** (0 errors, 0 warnings) |
| **SEO Unit Tests** | `npx vitest run --configLoader runner --environment node src/app/__tests__/seo-routes.test.ts` | **PASS** (4/4 tests passed) |
| **Next.js Production Build** | `sudo docker compose build elance-app-ui` (`npm run build`, Next.js 16.4.6 Turbopack) | **PASS** (67.8s, image `1e0cb96e41bd`) |
| **Built Artifact Inspection** | `docker run --rm acya-elance-app-ui cat .next/server/app/robots.txt.body .next/server/app/sitemap.xml.body` | **PASS** |
| **Live Production Validation** | `curl -sS -D -` + `xml.etree.ElementTree` | **PASS** |

*Note on host Vitest/Next build:* The host shell runs Node `v20.18.1` and lacks outbound IPv6 connectivity to `fonts.googleapis.com`, so Vitest required `--configLoader runner --environment node` and the production Next.js Turbopack build was executed inside the production Docker build stage (`node:20-alpine` on IPv4 bridge networking).

---

## 8. Deployment Status

- **Target Service:** `elance-app-ui` only (`sudo docker compose up -d --no-deps elance-app-ui`).
- **Container Status:** `elance-app-ui` (`5a8b68950db9`) running cleanly on `127.0.0.1:5000->3000/tcp`.
- **Unrelated Services:** Untouched (`elance-app-api`, `admin-elance-back`, `admin-elance-front`, PostgreSQL, n8n, Portainer were not restarted).
- **Rollback Readiness:** `acya-elance-app-ui:rollback-20261216` (`f270754279b4`) remains intact.

---

## 9. Remaining Manual Google Search Console Actions

Complete the following steps in Google Search Console for `https://acya.site`:

1. Open **Google Search Console** and select the `acya.site` property.
2. Navigate to **Indexing → Sitemaps**.
3. Click the erroneous `/robots.txt` entry and choose **Remove sitemap** (via the three-dot menu) if the interface permits.
4. Keep `/sitemap.xml` as the sole submitted sitemap.
5. Navigate to **Settings → Crawling → robots.txt** and verify that Googlebot fetches `https://acya.site/robots.txt` with HTTP 200 and no syntax errors (trigger **Request a recrawl** if needed).
6. Resubmit `https://acya.site/sitemap.xml` if you want Google to re-fetch the updated `<lastmod>` timestamp immediately.
7. Monitor **Indexing → Pages** and **URL Inspection** over the next few days to verify indexing status for the 5 canonical public URLs (note: successful sitemap submission enables discovery and crawling, but does not by itself guarantee immediate indexing).

### Optional Follow-Up (Nginx Maintenance Window)

- Remove the duplicate `add_header Content-Type` and `add_header Cache-Control` directives from `location = /robots.txt` and `location = /sitemap.xml` in `/etc/nginx/sites-available/default` (Next.js already sends `Content-Type` and `Cache-Control`, and `add_header` inside location blocks overrides inherited security headers).
- Add a `301` redirect from `https://www.acya.site` to `https://acya.site` in Nginx so all traffic consolidates on the preferred apex hostname.
