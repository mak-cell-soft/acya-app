# ACYA OMEGA — Wave 5.1 Default-Deny Firewall Execution Report (`HIGH-02`)

**Execution ID:** ACYA-WAVE5-1-20261130  
**Date:** 2026-11-30 (UTC)  
**Target Host:** `vps-1d2bffb5` (`51.210.10.108` / `2001:41d0:404:200::3e9a`)  
**Finding Remediated:** `HIGH-02` — No Default-Deny Host Firewall (IPv4 & IPv6)  
**Status:** **VALIDATED & PERSISTED** (Zero service restarts, zero downtime)

---

## 1. Pre-Execution Investigation & Backups

### 1.1 IPv6 & Docker Networking Findings
- **Docker IPv6:** All 5 Docker networks (`acya-app_wood-app-network`, `acya_n8n_network`, `acya-restore-net`, `acya-restore-n8n-net`, `bridge`) confirmed `EnableIPv6=false`.
- **Kernel Forwarding:** `net.ipv4.ip_forward = 1` (Docker IPv4), `net.ipv6.conf.all.forwarding = 0`, `net.ipv6.conf.ens3.forwarding = 0`.
- **IPv6 Listeners:** Only `[::]:22` (`sshd`) and `[::]:49299` (`wg0` WireGuard).
- **WireGuard State:** Active `wg0` (`10.200.0.2/24`, UDP `49299`, peer `41.230.32.173:51820`, persistent keepalive `25s`).

### 1.2 Preserved Backups & Restore Verification
All active and persisted rulesets were backed up to `/home/ubuntu/acya-app/backups/wave5/`:
- `rules.v4.pre-wave51` — validated with `sudo iptables-restore --test` (`IPV4_RESTORE_TEST_OK`)
- `rules.v6.pre-wave51` — validated with `sudo ip6tables-restore --test` (`IPV6_RESTORE_TEST_OK`)
- `etc-rules.v4.orig` and `etc-rules.v6.orig` (copies of `/etc/iptables/rules.v4` and `/etc/iptables/rules.v6`)

### 1.3 Privileged Automatic Rollback Mechanism
- Removed any stale `/tmp/wave51_firewall_confirmed` marker.
- Armed a **root-privileged, SSH-disconnect-surviving 180-second systemd timer** (`acya-wave51-rollback.timer`) via `sudo systemd-run --on-active=180s` that would automatically restore both `rules.v4.pre-wave51` and `rules.v6.pre-wave51` if `/tmp/wave51_firewall_confirmed` was not created before expiry.
- Verified active timer (`LEFT: 2min 59s`) before applying rules; disarmed only after all validation tests succeeded (`ROLLBACK_TIMER_DISARMED`).

---

## 2. Before / After Firewall Policies

| Table / Chain | Before Wave 5.1 | After Wave 5.1 |
| :--- | :---: | :---: |
| IPv4 `filter/INPUT` | **`ACCEPT`** (only ports `9100`/`9095` dropped) | **`DROP`** (explicit allowlist only) |
| IPv4 `filter/FORWARD` | `DROP` | `DROP` |
| IPv4 `filter/DOCKER-USER` | Empty | Blocks unsolicited external `-i ens3` traffic; preserves `ESTABLISHED,RELATED`, `lo`, `br-+` |
| IPv6 `filter/INPUT` | **`ACCEPT`** (0 rules) | **`DROP`** (explicit allowlist + ICMPv6 NDP/PMTUD) |
| IPv6 `filter/FORWARD` | **`ACCEPT`** (0 rules) | **`DROP`** |
| IPv6 `filter/DOCKER-USER` | Empty | Blocks unsolicited external `-i ens3` IPv6 traffic |

---

## 3. Exact Applied Rules

### 3.1 IPv4 `filter` (`INPUT` & `DOCKER-USER`)
```text
Chain INPUT (policy DROP)
  ACCEPT  all   -i lo                              /* allow loopback */
  ACCEPT  all   -m conntrack --ctstate RELATED,ESTABLISHED
  ACCEPT  all   -i wg0                             /* allow WireGuard VPN interface */
  ACCEPT  udp   -i ens3 --sport 67 --dport 68      /* allow OVH DHCPv4 client */
  ACCEPT  icmp  --icmp-type 3/4                    /* allow ICMP PMTUD */
  ACCEPT  icmp  --icmp-type 3                      /* allow ICMP dest-unreach */
  ACCEPT  icmp  --icmp-type 11                     /* allow ICMP time-exceeded */
  ACCEPT  icmp  --icmp-type 8 limit: 5/sec burst 10 /* allow rate-limited ICMP echo */
  ACCEPT  tcp   --dport 22                         /* allow SSH (publickey + fail2ban) */
  ACCEPT  tcp   --dports 80,443                    /* allow Nginx HTTP/HTTPS */
  ACCEPT  udp   --dport 49299                      /* allow WireGuard tunnel */
  ACCEPT  tcp   -s 51.254.216.8/32 --dport 9100    /* node_exporter: allow monitoring VPS */
  ACCEPT  tcp   -s 172.18.0.0/16   --dport 9095    /* scheduler: allow docker containers */
  ACCEPT  tcp   -s 51.254.216.8/32 --dport 9095    /* scheduler: allow Admin/Storage VPS */

Chain DOCKER-USER
  RETURN  all   -m conntrack --ctstate RELATED,ESTABLISHED
  RETURN  all   -i lo
  RETURN  all   -i br-+
  DROP    all   -i ens3                            /* block unsolicited external IPv4 to Docker */
  RETURN  all
```

### 3.2 IPv6 `filter` (`INPUT`, `FORWARD` & `DOCKER-USER`)
```text
Chain INPUT (policy DROP)
  ACCEPT  all        -i lo                         /* allow loopback v6 */
  ACCEPT  all        -m conntrack --ctstate RELATED,ESTABLISHED
  ACCEPT  ipv6-icmp                                /* allow ICMPv6 NDP and PMTUD */
  ACCEPT  tcp        --dport 22                    /* allow SSH v6 */
  ACCEPT  tcp        --dports 80,443               /* allow Nginx HTTP/HTTPS v6 */
  ACCEPT  udp        --dport 49299                 /* allow WireGuard tunnel v6 */

Chain FORWARD (policy DROP)
  DOCKER-USER    all
  DOCKER-FORWARD all

Chain DOCKER-USER
  RETURN  all   -m conntrack --ctstate RELATED,ESTABLISHED
  RETURN  all   -i lo
  DROP    all   -i ens3                            /* block unsolicited external IPv6 to Docker */
  RETURN  all
```

---

## 4. Validation Evidence

| Validation Check | Result | Evidence |
| :--- | :---: | :--- |
| External HTTPS (`acya.site`, `admin.acya.site`, `socobois.acya.site`, `n8n.acya.site`) | **PASS** | All returned `HTTP 200 \| TLS 0 \| Proto 2` |
| Tenant API via Nginx (`socobois.acya.site/api/Enterprise/config`) | **PASS** | `HTTP 200 \| TLS 0 \| Proto 2` |
| Admin UI ↔ Admin API (`admin.acya.site/api/auth/session`) | **PASS** | `HTTP 401 \| TLS 0 \| Proto 2` |
| Independent SSH IPv4 (`51.210.10.108:22`) | **PASS** | Connected, `Authentications that can continue: publickey` |
| Independent SSH IPv6 (`[2001:41d0:404:200::3e9a]:22`) | **PASS** | Connected, `Authentications that can continue: publickey` |
| `fail2ban` `sshd` jail (`nftables` `filter - 1`) | **PASS** | Active (`Currently banned: 1`, `Total banned: 20159`) |
| WireGuard (`wg0`, UDP `49299`) | **PASS** | Interface UP, `49299/udp` & `-i wg0` explicitly permitted |
| Core API ↔ PostgreSQL (`/api/ApiHealth/HealthCheck`) | **PASS** | `{"status":"Healthy","database":"Connected"} \| HTTP 200` |
| n8n ↔ `postgres-n8n` (`/healthz`) | **PASS** | `{"status":"ok"} \| HTTP 200` |
| Docker (`172.18.0.0/16`) ↔ Backup Scheduler (`172.18.0.1:9095`) | **PASS** | Reached scheduler (`HTTP 404`, `1 pkt` matched `9095` rule) |
| Container Outbound DNS + HTTPS (`wood-app-api` → `https://deb.debian.org/`) | **PASS** | `HTTP 200` (`30 pkts` matched `DOCKER-USER` `RELATED,ESTABLISHED`) |
| Unsolicited Inbound Blocking | **PASS** | `Chain INPUT (policy DROP 7 packets, 300 bytes)` actively dropping unmatched packets |
| Persistence (`netfilter-persistent save`) | **PASS** | `/etc/iptables/rules.v4` and `/etc/iptables/rules.v6` saved and verified `:INPUT DROP` & `:FORWARD DROP` |
| Zero Restarts | **PASS** | Docker daemon and all 9 containers remained running without interruption |

---

## 5. Rollback Procedure & Remaining Limitations

- **Instant Rollback:**
  ```bash
  sudo iptables-restore < /home/ubuntu/acya-app/backups/wave5/rules.v4.pre-wave51
  sudo ip6tables-restore < /home/ubuntu/acya-app/backups/wave5/rules.v6.pre-wave51
  sudo netfilter-persistent save
  ```
- **Remaining Limitations:**
  - SSH (`22/tcp`) and WireGuard (`49299/udp`) remain open to `0.0.0.0/0` / `::/0` because operator/peer IPs may rotate dynamically; both rely on cryptographic key auth (`publickey`-only + `fail2ban` on SSH; Noise_IKpsk2 on WireGuard).
  - Outbound (`OUTPUT`) policy remains `ACCEPT` so updates, Let's Encrypt ACME, GitHub API, SMTP/Mailgun, and Firebase FCM dispatch work uninterrupted.
  - **Waves 5.3 (`MED-02` container hardening) and 5.4 (`HIGH-03` PostgreSQL least privilege) remain untouched** pending explicit authorization.
