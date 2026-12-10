# ACYA — Staging VPS Provisioning & DNS/HTTPS Report (Steps 3 & 4)

- **Date (UTC):** `2026-12-10`
- **Status:** **BLOCKED — REQUIRES EXTERNAL CLOUD PROVIDER & DNS CREDENTIALS**
- **Approved Spec (B-1):** Dedicated Ubuntu 24.04 LTS VPS — 4 vCPU, 8 GB RAM, 80 GB NVMe SSD (~€12–€18/month)
- **Approved Hostnames (B-2):**
  - `socobois.staging.acya.site`
  - `staging-api.acya.site`
- **Production Impact:** **ZERO** (Production VPS `vps-1d2bffb5`, production DNS, production Nginx, and production firewall untouched)

---

## 1. Blocker Summary

| Step | Status | Exact Blocker |
| :--- | :---: | :--- |
| **Step 3 — Provision Dedicated Staging VPS** | **BLOCKED** | No cloud provider account/API credentials (Hetzner / OVHcloud) or SSH access to a newly created staging VPS exist in this session. |
| **Step 4 — Configure Staging DNS & HTTPS** | **BLOCKED** | No DNS registrar API credentials for `acya.site` to create `A` records (`socobois.staging.acya.site`, `staging-api.acya.site`), and no staging VPS IP/SSH access yet. |

---

## 2. Ready-to-Execute Provisioning & Hardening Blueprint (For New Staging VPS)

### 2.1 Host Bootstrap (Run on New Ubuntu 24.04 Staging VPS Only)
```bash
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl gnupg nginx certbot python3-certbot-nginx apache2-utils ufw git

# Install Docker Engine + Compose v2
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"

# Independent staging firewall (UFW)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable

# Independent staging backup directory
sudo mkdir -p /opt/acya-staging-backups /opt/acya-staging/storage/private
sudo chown -R "$USER":"$USER" /opt/acya-staging /opt/acya-staging-backups
```

### 2.2 DNS Records (Add ONLY These Two Records — Never Modify Production Records)
| Type | Hostname | Target | TTL |
| :--- | :--- | :--- | :---: |
| `A` | `socobois.staging.acya.site` | `<STAGING_VPS_PUBLIC_IP>` | `300` |
| `A` | `staging-api.acya.site` | `<STAGING_VPS_PUBLIC_IP>` | `300` |

### 2.3 Staging Nginx Reverse Proxy + Restricted Access + Let's Encrypt HTTPS
```bash
# Create staging HTTP Basic Auth credentials (restricts staging access beyond ERP login)
sudo htpasswd -c /etc/nginx/.htpasswd_acya_staging uat-reviewer

# Issue TLS certificates (after DNS A records propagate)
sudo certbot --nginx -d socobois.staging.acya.site -d staging-api.acya.site
```

Staging Nginx server blocks (`/etc/nginx/sites-available/acya-staging.conf`):
- `socobois.staging.acya.site` → `proxy_pass http://127.0.0.1:5000;` with `auth_basic "ACYA Staging UAT";` (or IP allowlist).
- `staging-api.acya.site` → `proxy_pass http://127.0.0.1:8080;` with `proxy_set_header X-Tenant-Slug "socobois";` and strict CORS for `https://socobois.staging.acya.site`.

### 2.4 Dedicated `docker-compose.staging.yml` Summary
- **Project name:** `-p acya-staging`
- **Services (3 only — no admin-api, no admin-ui, no n8n):**
  1. `staging-postgres` (`postgres:15-alpine`, private `acya-staging-network` only, NO host port `5432`, volume `acya_staging_pgdata`)
  2. `staging-api` (`acya-staging-api:9d55c0e7`, `127.0.0.1:8080:80`, `ASPNETCORE_ENVIRONMENT=Staging`, `MultiTenancy__Enabled=true`, `read_only: true`, `cap_drop: ALL`, `no-new-privileges:true`, SMTP/TEJ/Firebase/n8n disabled)
  3. `staging-ui` (`acya-staging-ui:9d55c0e7`, `127.0.0.1:5000:3000`, `NEXT_PUBLIC_API_URL=https://staging-api.acya.site/api/`, `read_only: true`, `cap_drop: ALL`)

---

## 3. Operator Action Required to Unblock
1. Provision the Ubuntu 24.04 VPS (4 vCPU / 8 GB RAM / 80 GB NVMe).
2. Add the two DNS `A` records (`socobois.staging.acya.site`, `staging-api.acya.site`) pointing to the new VPS IP.
3. Provide SSH access (or execute Sections 2.1–2.3 on the staging VPS) to proceed to Step 5.
