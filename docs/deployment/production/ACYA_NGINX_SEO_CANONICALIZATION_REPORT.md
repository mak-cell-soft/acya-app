# ACYA — Nginx SEO Canonicalization & Header Cleanup Report

**Date:** 2026-12-16  
**Host Configuration Modified:** `/etc/nginx/sites-available/default`  
**Backup Created:** `/etc/nginx/sites-available/default.bak.20261216T084700Z`  
**Branch:** `fix/settings-excel-export-401`

---

## 1. Executive Summary

Targeted Nginx remediation on the ACYA production VPS resolved two technical SEO issues without restarting any Docker containers or modifying unrelated services:

1. **`www.acya.site` Canonicalization:** `https://www.acya.site/*` and `http://www.acya.site/*` now issue a single-hop `HTTP 301` redirect to `https://acya.site/*` while preserving URL paths and query parameters.
2. **Duplicate Header Cleanup on `/robots.txt` & `/sitemap.xml`:** Removed redundant Nginx `add_header Content-Type` and `add_header Cache-Control` directives from `location = /robots.txt` and `location = /sitemap.xml`. Both endpoints now emit a single `content-type`, a single `cache-control` (`public, max-age=0, must-revalidate` from Next.js), and inherit all 6 production security headers from `/etc/nginx/snippets/acya-security-headers.conf`.

---

## 2. Initial Configuration (Phase 1 Audit)

Enabled sites in `/etc/nginx/sites-enabled/`:

| Symlink | `server_name` Directives | Role |
| :--- | :--- | :--- |
| `default` | `acya.site www.acya.site` (443), `admin.acya.site` (443), `~^(?<tenant>[^.]+)\.acya\.site$` (443), combined port 80 redirect | Main ERP, Backoffice Admin, Multi-tenant wildcard |
| `container.acya.site` | `container.acya.site` (80, 443) | Portainer UI |
| `n8n.acya.site` | `n8n.acya.site` (443) | n8n automation |
| `drop-unknown` | `_` | Catch-all drop for unknown hosts |

### Relevant Initial Directives in `/etc/nginx/sites-available/default`

1. **Apex + `www` combined block (line 2):**
   ```nginx
   server {
       server_name acya.site www.acya.site;
       ...
   ```
2. **Redundant `add_header` directives in SEO locations (lines 82–105):**
   ```nginx
   location = /robots.txt {
       proxy_pass http://localhost:5000/robots.txt;
       ...
       add_header Content-Type "text/plain; charset=utf-8" always;
       add_header Cache-Control "public, max-age=3600" always;
   }

   location = /sitemap.xml {
       proxy_pass http://localhost:5000/sitemap.xml;
       ...
       add_header Content-Type "application/xml; charset=utf-8" always;
       add_header Cache-Control "public, max-age=3600" always;
   }
   ```
3. **Port 80 redirect block (lines 324–328):**
   ```nginx
   server {
       listen 80;
       server_name acya.site www.acya.site admin.acya.site n8n.acya.site ~^(?<tenant>[^.]+)\.acya\.site$;
       return 301 https://$host$request_uri;
   }
   ```

---

## 3. Root Causes

1. **`https://www.acya.site/` Returning HTTP 200:** Both `acya.site` and `www.acya.site` shared the same HTTPS `server` block proxying to `http://localhost:5000`, so `www.acya.site` served full HTML (`HTTP 200`) instead of redirecting to the canonical apex hostname. Meanwhile, `http://www.acya.site/*` redirected to `https://www.acya.site/*` rather than directly to `https://acya.site/*`.
2. **Duplicate `Content-Type` and `Cache-Control` Headers:** Direct inspection of the upstream Next.js container (`http://127.0.0.1:5000/robots.txt` and `http://127.0.0.1:5000/sitemap.xml`) confirmed that Next.js already sets:
   - `content-type: text/plain` (for `/robots.txt`) and `content-type: application/xml` (for `/sitemap.xml`)
   - `cache-control: public, max-age=0, must-revalidate`
   
   Because Nginx `add_header` **appends** rather than replaces upstream headers, the location-level `add_header` directives duplicated both `content-type` and `cache-control`. Furthermore, per Nginx inheritance rules, defining any `add_header` inside a `location` block suppressed all 6 server-level security headers from `/etc/nginx/snippets/acya-security-headers.conf` on `/robots.txt` and `/sitemap.xml`.

---

## 4. Configuration Changes Applied

Exact unified diff applied to `/etc/nginx/sites-available/default`:

```diff
--- /etc/nginx/sites-available/default.bak.20261216T084700Z
+++ /etc/nginx/sites-available/default
@@ -1,5 +1,5 @@
 server {
-    server_name acya.site www.acya.site;
+    server_name acya.site;
 
     error_log /var/log/nginx/woodapp-error.log;
     access_log /var/log/nginx/woodapp-access.log;
@@ -78,7 +78,7 @@
         proxy_intercept_errors on;
     }
 
-    # ── SEO: robots.txt with correct Content-Type ──────────────────────────
+    # ── SEO: robots.txt (upstream Next.js sets Content-Type & Cache-Control) ──
     location = /robots.txt {
         proxy_pass http://localhost:5000/robots.txt;
         proxy_http_version 1.1;
@@ -87,11 +87,9 @@
         proxy_set_header Host $host;
         proxy_cache_bypass $http_upgrade;
         proxy_set_header X-Forwarded-Proto $scheme;
-        add_header Content-Type "text/plain; charset=utf-8" always;
-        add_header Cache-Control "public, max-age=3600" always;
     }
 
-    # ── SEO: sitemap.xml with correct XML Content-Type ─────────────────────
+    # ── SEO: sitemap.xml (upstream Next.js sets Content-Type & Cache-Control) ─
     location = /sitemap.xml {
         proxy_pass http://localhost:5000/sitemap.xml;
         proxy_http_version 1.1;
@@ -100,8 +98,6 @@
         proxy_set_header Host $host;
         proxy_cache_bypass $http_upgrade;
         proxy_set_header X-Forwarded-Proto $scheme;
-        add_header Content-Type "application/xml; charset=utf-8" always;
-        add_header Cache-Control "public, max-age=3600" always;
     }
 
     # ── Caching: Next.js static assets (content-hashed — safe to cache 1yr)
@@ -158,6 +154,21 @@
     ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem; # managed by Certbot
 }
 
+# ── SEO: Canonicalize https://www.acya.site -> https://acya.site ────────────
+server {
+    listen 443 ssl;
+    http2 on;
+    server_name www.acya.site;
+    include /etc/nginx/snippets/acya-security-headers.conf;
+
+    ssl_certificate /etc/letsencrypt/live/acya.site/fullchain.pem; # managed by Certbot
+    ssl_certificate_key /etc/letsencrypt/live/acya.site/privkey.pem; # managed by Certbot
+    include /etc/letsencrypt/options-ssl-nginx.conf; # managed by Certbot
+    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem; # managed by Certbot
+
+    return 301 https://acya.site$request_uri;
+}
+
 server {
     listen 443 ssl;
     http2 on;
@@ -323,6 +334,12 @@
 
 server {
     listen 80;
-    server_name acya.site www.acya.site admin.acya.site n8n.acya.site ~^(?<tenant>[^.]+)\.acya\.site$;
+    server_name www.acya.site;
+    return 301 https://acya.site$request_uri;
+}
+
+server {
+    listen 80;
+    server_name acya.site admin.acya.site n8n.acya.site ~^(?<tenant>[^.]+)\.acya\.site$;
     return 301 https://$host$request_uri;
 }
```

---

## 5. Before / After HTTP Headers

### `https://acya.site/robots.txt`

| Before | After |
| :--- | :--- |
| `content-type: text/plain` + `content-type: text/plain; charset=utf-8` (duplicate) | `content-type: text/plain` (single) |
| `cache-control: public, max-age=0, must-revalidate` + `cache-control: public, max-age=3600` (duplicate) | `cache-control: public, max-age=0, must-revalidate` (single) |
| Security headers suppressed (0/6) | All 6 security headers inherited (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `CORP`) |

### `https://acya.site/sitemap.xml`

| Before | After |
| :--- | :--- |
| `content-type: application/xml` + `content-type: application/xml; charset=utf-8` (duplicate) | `content-type: application/xml` (single) |
| `cache-control: public, max-age=0, must-revalidate` + `cache-control: public, max-age=3600` (duplicate) | `cache-control: public, max-age=0, must-revalidate` (single) |
| Security headers suppressed (0/6) | All 6 security headers inherited (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `CORP`) |

---

## 6. Redirect Validation

| Request URL | Before | After | Location / Final Result |
| :--- | :--- | :--- | :--- |
| `https://www.acya.site/` | `HTTP/2 200` | `HTTP/2 301` | `https://acya.site/` |
| `https://www.acya.site/contact?ref=seo&utm=1` | `HTTP/2 200` | `HTTP/2 301` | `https://acya.site/contact?ref=seo&utm=1` (1 redirect, final `HTTP 200`, no loops) |
| `http://www.acya.site/solutions/gestion-chantier?test=1` | `HTTP/1.1 301` → `https://www.acya.site/...` | `HTTP/1.1 301` | `https://acya.site/solutions/gestion-chantier?test=1` (single hop) |
| `https://acya.site/` | `HTTP/2 200` | `HTTP/2 200` | Canonical apex, no redirect |

---

## 7. TLS Validation

Certificate `/etc/letsencrypt/live/acya.site/fullchain.pem` validated via `openssl x509` and live `openssl s_client` on both `acya.site:443` and `www.acya.site:443`:

- **Subject:** `CN=acya.site`
- **Issuer:** `C=US, O=Let's Encrypt, CN=YE2`
- **SANs:** `DNS:*.acya.site, DNS:acya.site`
- **Validity:** `Oct 30 01:18:52 2026 GMT` → `Jan 28 01:18:51 2027 GMT`

---

## 8. Nginx Reload Evidence

```text
$ sudo nginx -t
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful

$ sudo systemctl reload nginx && sudo systemctl is-active nginx
active
```

---

## 9. Production Health & Subdomain Verification

| Endpoint / Service | Verification Result |
| :--- | :--- |
| `https://acya.site/` | `HTTP 200` |
| `https://admin.acya.site/` | `HTTP 200` |
| `https://n8n.acya.site/` | `HTTP 200` |
| `https://socobois.acya.site/` | `HTTP 200` |
| `https://socobois.acya.site/api/Enterprise/tenant-info` | `HTTP 401` (backend API reachable through Nginx with tenant routing) |
| Docker containers (`elance-app-ui`, `elance-app-api`, `admin-elance-front`, `admin-elance-back`, `n8n`, `postgres-n8n`, `wood-app-postgres`, `portainer`) | **0 restarts** — all containers uninterrupted |

---

## 10. Rollback Instructions

If rollback is ever required, restore the pre-change backup and reload Nginx gracefully:

```bash
sudo cp -p /etc/nginx/sites-available/default.bak.20261216T084700Z /etc/nginx/sites-available/default
sudo nginx -t && sudo systemctl reload nginx
```
