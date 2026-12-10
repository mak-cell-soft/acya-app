# ACYA — Phase 0.5B: Production VPS Security Preflight Report

**Audit Date (UTC):** 2026-12-07 12:05–12:08 UTC  
**Target Host:** `vps-1d2bffb5` (`vps-1d2bffb5.vps.ovh.net`)  
**Role:** ACYA Production VPS (Élancé ERP UI, .NET Core API, Backoffice Suite, PostgreSQL, n8n, Host Nginx)  
**Reference Admin VPS:** `vps-b92b4ae6` (`monitor.acya.site`)  
**Execution Mode:** Privileged, strictly **READ-ONLY** diagnostic and evidence-collection mission  

---

## 1. Executive Summary

This report documents the privileged, strictly read-only security preflight of the ACYA Production VPS (`vps-1d2bffb5`) conducted prior to Phase 1 (Admin monitoring hardening), Phase 2 (Admin ↔ Production WireGuard private networking), and Phase 3 (centralized logging).

### Key Verified Findings

1. **Firewall Posture (Strong Baseline, Not UFW):** UFW is **not installed**. Host firewalling is enforced via `iptables-nft` and `ip6tables-nft` persisted through `netfilter-persistent` (`/etc/iptables/rules.v4`, `/etc/iptables/rules.v6`), with default `DROP` on `INPUT` and `FORWARD` for both IPv4 and IPv6, explicit `DOCKER-USER` external drop rules on `ens3`, `127.0.0.1`-only Docker port bindings, and `raw PREROUTING` anti-spoofing rules.
2. **Node Exporter (`TCP/9100`) — `RESTRICTED BY FIREWALL`, Cleartext Scrape Confirmed:** `node_exporter` (`v1.12.1`) runs as a hardened host systemd service bound to `<PROD_PUBLIC_IPV4>:9100` (not Docker). Inbound TCP/9100 is restricted by `iptables` solely to `<ADMIN_VPS_PUBLIC_IPV4>/32` — **not** open to `0.0.0.0/0`. However, an active `ESTABLISHED` TCP connection from `<ADMIN_VPS_PUBLIC_IPV4>` to `<PROD_PUBLIC_IPV4>:9100` with no `--web.config.file` (no TLS, no auth) **confirms SEC-01** (cleartext HTTP metrics scraping over the public Internet).
3. **Critical WireGuard Collision Discovered (`wg0` & UDP `49299` Already In Use):** Contrary to a greenfield assumption, interface `wg0` (`10.200.0.2/24`) is **already active** on **UDP `49299`** peering with an external host (`10.200.0.1/32` at `<WG0_PEER_PUBLIC_IPV4>:51820`), and `wg-quick@wg0.service` is **disabled** (non-persistent across reboots). Furthermore, `iptables` allows unrestricted `INPUT` from `wg0` (`-A INPUT -i wg0 -j ACCEPT`). While `10.10.0.0/24` has **zero subnet conflict**, Phase 2 **must not** overwrite `wg0` or reuse UDP `49299` without an explicit architectural decision (recommended: dedicated `wg1` on a separate UDP port).
4. **Core App Containers Hardened; DB & Automation Containers Unhardened:** All four ACYA application containers (`elance-app-ui`, `elance-app-api`, `admin-elance-front`, `admin-elance-back`) run non-root with `ReadonlyRootfs=true`, `CapDrop=[ALL]`, `no-new-privileges:true`, AppArmor `docker-default`, CPU/memory/PID limits, and log rotation. By contrast, `8cdff3364501_wood-app-postgres`, `postgres-n8n`, and `n8n` lack `CapDrop`, `no-new-privileges`, and CPU/memory/PID limits; `8cdff3364501_wood-app-postgres` also lacks log rotation, and two restore-test containers (`acya-restore-test-pg`, `acya-restore-n8n-pg`) have remained running for 7 weeks.
5. **PostgreSQL Protected from Public Network Access:** Zero host ports are published for PostgreSQL, no host `postgresql.service` exists, and Docker/iptables rules block external access to container IPs. Internal gaps remain (`ssl = off`, `log_connections = off`, no container resource/log limits, bind-mounted data path inside the git repo).
6. **Fresh Off-Host Backups Operational, with Minor Warnings:** Automated daily Restic (`0.19.1`) backups via `acya-backup-runner` (`v2.0.0`) last succeeded ~9.5 hours before this audit (`2026-12-07T02:30:37Z`, exit 0, snapshot verified, 16/16 tenant schemas covered) to a remote SFTP repository hosted on the Admin/Storage VPS. Four stale shared locks exist in the remote repository, retention/pruning configuration is not managed on Production, and `storage/private/support` is not yet included in `fileSources`.
7. **Audit/Logging & OS Lifecycle Gaps:** `auditd`, `wazuh-agent`, and centralized log shippers are absent (**SEC-05 confirmed**). In addition, the host runs **Ubuntu 25.04 (Plucky Puffin)** (an interim 9-month release whose standard support ended in January 2026), creating an operational/patching risk prior to Phase 3 package installations.

---

## 2. Target Identity and Capacity Baseline

### Host Identity (Verified Match)

| Attribute | Verified Value |
| :--- | :--- |
| Static Hostname | `vps-1d2bffb5` (**MATCHES expected target**) |
| FQDN (`hostname -f`) | `vps-1d2bffb5.vps.ovh.net` |
| Virtualization / Platform | KVM / OpenStack Nova (OVH VPS) |
| Operating System | Ubuntu 25.04 (`Plucky Puffin`, non-LTS interim release — standard EOL Jan 2026) |
| Kernel | `Linux 6.14.0-37-generic #37-Ubuntu SMP PREEMPT_DYNAMIC x86_64` |
| Execution Account | `uid=1000(ubuntu)` (groups: `ubuntu`, `adm`, `cdrom`, `sudo`, `dip`, `lxd`) |
| Uptime / Load Average | Up `151 days, 15:45` (since Jul 2026); load: `0.50, 0.17, 0.05` (6 vCPUs) |
| Failed Systemd Units | `0` failed units |

### Compute, Memory, Swap, and Storage Capacity

| Resource | Capacity | Current Utilization | Headroom / Notes |
| :--- | :--- | :--- | :--- |
| CPU | 6 vCPUs (`Intel Core Haswell, no TSX`, 6 sockets × 1 core) | Load `0.50` (1m) | Ample CPU headroom; note `Spec store bypass: Vulnerable` |
| RAM | `11 GiB` (`11.4 GiB` Docker total) | `3.3 GiB` used, `8.4 GiB` buff/cache | `8.1 GiB` available (~71% free/available) |
| Swap | `4.0 GiB` (`/swapfile`, prio `-2`) | `271.2 MiB` used (`~6.6%`) | `3.7 GiB` free |
| Root Filesystem (`/`) | `96 GiB` (`/dev/sda1`, `ext4`, `discard,commit=30`) | `30 GiB` used (`32%`) | `67 GiB` available |
| `/boot` | `989 MiB` (`/dev/sda13`, `ext4`) | `129 MiB` used (`14%`) | `794 MiB` available |
| `/boot/efi` | `105 MiB` (`/dev/sda15`, `vfat`) | `6.1 MiB` used (`6%`) | `99 MiB` available |
| `/tmp` & `/dev/shm` | `5.8 GiB` each (`tmpfs`) | `273 MiB` (`/tmp`), `0` (`/dev/shm`) | `nosuid,nodev` mounted |

### Key Filesystem Placements
- **Docker Data Root:** `/var/lib/docker` (`overlay2` on `ext4` `/dev/sda1` — shares root filesystem; `7.33 GB` images with `5.12 GB` reclaimable, `477 MB` volumes).
- **Primary PostgreSQL Data:** Bind-mounted at `/home/ubuntu/acya-app/wood-app.api/postgres-data-new_2026_04_22` (container `PGDATA=/var/lib/postgresql/data/pgdata`) on `/dev/sda1` (`176 MiB` currently used).
- **n8n & Restore PostgreSQL Volumes:** Named Docker volumes under `/var/lib/docker/volumes/` on `/dev/sda1`.

---

## 3. Firewall and Network Security

### Firewall Architecture & Persistence

| Control | Observed State | Evidence |
| :--- | :--- | :--- |
| UFW | **Not installed** | `sudo: ufw: command not found` |
| Active Engine | `iptables-nft` / `ip6tables-nft` + `nftables` (Fail2Ban table) | `nft list ruleset`, `iptables -S`, `ip6tables -S` |
| Persistence | `netfilter-persistent.service` **enabled & active (exited)** | `/etc/iptables/rules.v4` & `rules.v6` (mtime `2026-11-30 10:16`) match live `INPUT`/`DOCKER-USER` rules |
| `nftables.service` | Disabled / inactive (dead) | Managed via `iptables-nft` compatibility layer; Fail2Ban dynamically maintains `table inet f2b-table` |

### Default Policies and Inbound Rules (IPv4 vs IPv6)

| Chain / Direction | IPv4 (`iptables`) | IPv6 (`ip6tables`) |
| :--- | :--- | :--- |
| `INPUT` Default Policy | **`DROP`** | **`DROP`** |
| `FORWARD` Default Policy | **`DROP`** | **`DROP`** |
| `OUTPUT` Default Policy | `ACCEPT` | `ACCEPT` |
| Loopback & `RELATED,ESTABLISHED` | `ACCEPT` | `ACCEPT` |
| ICMP / ICMPv6 | PMTUD, dest-unreach, time-exceeded, rate-limited echo (`5/s`, burst `10`) | `ipv6-icmp` `ACCEPT` |
| DHCPv4 (`ens3` sport 67 → dport 68) | `ACCEPT` | N/A |
| `TCP/22` (SSH) | `ACCEPT` (any source; protected by Fail2Ban `f2b-table` at `priority filter - 1`) | `ACCEPT` (any source) |
| `TCP/80, 443` (Nginx) | `ACCEPT` (any source) | `ACCEPT` (any source; **note:** Nginx listens IPv4-only) |
| `UDP/49299` (WireGuard `wg0`) | `ACCEPT` (any source) | `ACCEPT` (any source) |
| `iifname wg0` (all protocols/ports) | **`ACCEPT` (unrestricted)** | Not present (no IPv6 on `wg0`) |
| `TCP/9100` (`node_exporter`) | `ACCEPT` **only** from `<ADMIN_VPS_PUBLIC_IPV4>/32` | Denied (default `DROP`; not listening on IPv6) |
| `TCP/9095` (`acya-scheduler-daemon`) | `ACCEPT` from `172.18.0.0/16` and `<ADMIN_VPS_PUBLIC_IPV4>/32` (also reachable via `wg0` due to blanket `iifname wg0 ACCEPT`) | Denied (default `DROP`) |

### Docker Firewall Isolation & Packet Path Analysis

- **`DOCKER-USER` (IPv4 & IPv6):** Runs **first** in `FORWARD` before `DOCKER-FORWARD`:
  - Allows `RELATED,ESTABLISHED`, `lo`, and `br-+` (IPv4 only).
  - Explicitly drops unsolicited external traffic from `ens3`: `-A DOCKER-USER -i ens3 -j DROP` (both IPv4 and IPv6).
- **Docker Published Ports (`iptables -t nat` & `iptables -t raw`):**
  - All five Docker published ports (`5000`, `5002`, `5678`, `8080`, `8082`) are bound strictly to `127.0.0.1` (`docker-proxy` + DNAT matching `-d 127.0.0.1/32`).
  - `iptables -t raw PREROUTING` drops packets arriving on non-`lo` interfaces destined to `127.0.0.1` on ports `5000, 5002, 5678, 8080, 8082` **and** drops direct packets addressed to container IPs (`172.18.0.2–7`, `172.19.0.2–3`) arriving from outside their own bridge interface.
- **Internal Restore Bridges:** `br-71b7e4167b1c` (`172.20.0.0/16`) and `br-56f3c088190f` (`172.21.0.0/16`) are `Internal=true` Docker bridges with `DOCKER-ISOLATION-STAGE-1` rules dropping all off-subnet traffic.

### Listening Sockets Summary (`ss -tulpn`, Public IP Redacted)

| Proto | Local Address:Port | Process | Effective External Reachability |
| :--- | :--- | :--- | :--- |
| TCP | `0.0.0.0:22`, `[::]:22` | `sshd` / `systemd` (`ssh.socket`) | Public IPv4 & IPv6 (key-only + Fail2Ban) |
| TCP | `0.0.0.0:80`, `0.0.0.0:443` | `nginx` (host service) | Public IPv4 only |
| UDP | `0.0.0.0:49299`, `[::]:49299` | Kernel WireGuard (`wg0`) | Public IPv4 & IPv6 |
| TCP | `<PROD_PUBLIC_IPV4>:9100` | `node_exporter` (PID `3303007`) | **Firewall-restricted** to `<ADMIN_VPS_PUBLIC_IPV4>/32` |
| TCP | `0.0.0.0:9095` | `python3` (`acya-scheduler-daemon`, PID `3600260`) | **Firewall-restricted** to `172.18.0.0/16`, `<ADMIN_VPS_PUBLIC_IPV4>/32`, and `wg0` (`10.200.0.0/24`) |
| TCP | `127.0.0.1:5000, 5002, 5678, 8080, 8082` | `docker-proxy` | Loopback only (proxied by host Nginx) |
| TCP | `127.0.0.1:10808`, `[::1]:10808` | `sshd-session` | Loopback only (active SSH tunnel/forwarding) |
| TCP/UDP | `127.0.0.53:53`, `127.0.0.54:53`, ephemeral `127.0.0.1:*` | `systemd-resolved`, `containerd`, IDE/agent local IPC | Loopback only |

### Network Interfaces & Routing Summary

| Interface | State | Addresses | Purpose |
| :--- | :--- | :--- | :--- |
| `ens3` | `UP` | `<PROD_PUBLIC_IPV4>/32`, `<PROD_PUBLIC_IPV6>/128`, link-local | Primary public NIC (OVH) |
| `wg0` | `UNKNOWN` (active) | `10.200.0.2/24` | Existing WireGuard VPN tunnel (`10.200.0.0/24`) |
| `docker0` | `DOWN` | `172.17.0.1/16` | Default bridge (unused) |
| `br-667ea0710721` | `UP` | `172.18.0.1/16` | `acya-app_wood-app-network` |
| `br-3f53c95f0e4d` | `UP` | `172.19.0.1/16` | `acya_n8n_network` |
| `br-71b7e4167b1c` | `UP` | `172.20.0.1/16` | `acya-restore-net` (`Internal=true`) |
| `br-56f3c088190f` | `UP` | `172.21.0.1/16` | `acya-restore-n8n-net` (`Internal=true`) |

---

## 4. SSH Effective Configuration

### Service & Listener Status
- `ssh.socket` (`enabled`, `active`) listens on `0.0.0.0:22` and `[::]:22`, socket-activating `ssh.service` (`active (running)` since `2026-07-08`, reloaded cleanly via `sshd -t` + `SIGHUP`).
- Login-capable accounts (`/etc/passwd`): `root` (`uid=0`), `ubuntu` (`uid=1000`).
- Authorized keys metadata (no key contents inspected):
  - `/root/.ssh/authorized_keys`: `0` keys (`0` bytes, mode `0600`).
  - `/home/ubuntu/.ssh/authorized_keys`: `2` keys (`2 × ssh-ed25519`, mode `0600`).

### Effective Runtime Directives (`sshd -T` and `sshd -T -C user=ubuntu,host=localhost,addr=127.0.0.1`)

Both global and `ubuntu`-contextual effective outputs are identical:

| Directive | Effective Value | Assessment |
| :--- | :--- | :--- |
| `permitrootlogin` | `no` | Hardened |
| `passwordauthentication` | `no` | Hardened |
| `pubkeyauthentication` | `yes` | Expected |
| `kbdinteractiveauthentication` | `no` | Hardened |
| `x11forwarding` | `no` | Hardened |
| `allowusers` / `allowgroups` | *(unset — all non-root users allowed)* | Gap — recommend restricting to `ubuntu` |
| `maxauthtries` | `6` (default) | Could tighten (e.g., `3`) |
| `logingracetime` | `120` (default) | Could tighten (e.g., `30`–`60`) |
| `clientaliveinterval` | `0` (disabled) | Gap — no idle session timeout |
| `clientalivecountmax` | `3` | Inactive while `ClientAliveInterval 0` |
| `allowtcpforwarding` | `yes` | **Active dependency observed** (`127.0.0.1:10808` / `[::1]:10808` via `sshd-session`) |
| `allowagentforwarding` | `yes` | Review whether required |
| `authenticationmethods` | `any` | Effective auth is still pubkey-only because password & kbd-interactive are `no` |

### Configuration Fragments & OpenSSH First-Match Analysis

`/etc/ssh/sshd_config` places `Include /etc/ssh/sshd_config.d/*.conf` **first**, before `KbdInteractiveAuthentication no`, `UsePAM yes`, and `X11Forwarding yes`. OpenSSH evaluates directives using **first-match-wins** semantics in lexical order:

1. `/etc/ssh/sshd_config.d/00-acya-hardening.conf` (`0600`, `2026-11-30`): Sets `PubkeyAuthentication yes`, `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `PermitRootLogin no`, `X11Forwarding no`.
2. `/etc/ssh/sshd_config.d/50-cloud-init.conf` (`0600`): Sets **`PasswordAuthentication yes`** — **conflicting fragment**. Currently neutralized *only* because `00-acya-hardening.conf` sorts ahead of `50-cloud-init.conf`.
3. `/etc/ssh/sshd_config.d/60-cloudimg-settings.conf` (`0644`): Sets `PasswordAuthentication no`.
4. `/etc/ssh/sshd_config`: Contains `X11Forwarding yes` — neutralized *only* because `00-acya-hardening.conf` was included earlier.

*(Hardening recommendations are documented separately in Section 11.)*

---

## 5. Fail2Ban and AppArmor

### Fail2Ban Status

| Attribute | Verified Value |
| :--- | :--- |
| Service State | `fail2ban.service` **enabled & active (running)** since `2026-07-08` (PID `830`) |
| Active Jails | `1` jail: `sshd` |
| Backend / Log Source | `systemd` journal (`_SYSTEMD_UNIT=ssh.service + _COMM=sshd`) |
| Enforcement Action | `nftables` (`table inet f2b-table`, `chain f2b-chain`, `priority filter - 1`, `reject with icmp port-unreachable`) |
| Thresholds (`/etc/fail2ban/jail.local`) | `maxretry = 5`, `findtime = 600` (`10m`), `bantime = 3600` (`1h`) |
| Observed Counters | Currently failed: `5`; Total failed: `262,845`; Currently banned: `5` (`<BANNED_IPV4_1..5>`); Total banned: `20,253` |
| Observations | Active brute-force volume is high (~134 bans/day). `f2b-table` is `inet` (IPv4/IPv6 capable), currently holding only an IPv4 set (`addr-set-sshd` of `type ipv4_addr`); no Nginx jails are configured. |

### AppArmor Status

| Attribute | Verified Value |
| :--- | :--- |
| Service State | `apparmor.service` **enabled & active (exited)**; kernel module loaded |
| Profiles Loaded | `170` total: **`89` enforce**, `5` complain (`Xorg`, `transmission-*`), `76` unconfined (desktop/userland tools) |
| Confined Processes | **`45` processes in enforce mode** (`0` complain, `0` unconfined with profile) |
| Docker Confinement | **All 9 running Docker containers** run under AppArmor profile **`docker-default` (enforce)** (44 container processes + `rsyslogd` under `rsyslogd` profile) |

---

## 6. Docker Security Inventory

### Docker Daemon Posture
- **Engine / Runtime:** Docker `28.2.2`, `containerd 2.1.3`, `runc 1.3.3`, Docker Compose `2.37.1`, Cgroup v2 (`systemd` driver), Storage `overlay2` on `/var/lib/docker`.
- **Daemon Security Options:** `apparmor`, `seccomp (builtin)`, `cgroupns`.
- **`/etc/docker/daemon.json`:** **Does not exist** (defaults active: `json-file` driver with no daemon-wide rotation, `live-restore: false`, default `icc: true` on `docker0`).
- **Disk Usage:** `21` images (`6` active, `7.33 GB`, `5.12 GB` / `69%` reclaimable); `12` local volumes (`8` active, `477.3 MB`, `170.9 MB` reclaimable).

### Per-Container Security Matrix (`.Config.Env` Explicitly Excluded)

| Container | Image | State / Restart | User | Priv | RO RootFS | CapDrop / Add | SecurityOpt / AppArmor | Limits (Mem / CPU / PIDs) | Log Rotation | Networks & Published Ports | Sensitive Mounts |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `elance-app-ui` | `acya-elance-app-ui` | Up 5d / `unless-stopped` | `node` | `false` | **`true`** | `[ALL]` / none | `no-new-privileges:true` / `docker-default` | `1 GiB` / `1.5` / `128` | `10m × 5` | `wood-app-net` (`172.18.0.6`); `127.0.0.1:5000→3000` | None (tmpfs caches `noexec,nosuid`) |
| `elance-app-api` | `acya-app-api` | Up 5d (healthy) / `unless-stopped` | `10001:10001` | `false` | **`true`** | `[ALL]` / none | `no-new-privileges:true` / `docker-default` | `2 GiB` / `2.0` / `256` | `10m × 5` | `wood-app-net` (`172.18.0.3`); `127.0.0.1:8080→80` | Firebase JSONs (`ro`), `storage/private/{mobile,support}` (`rw`), DP keys vol |
| `admin-elance-front` | `acya-app-admin-ui` | Up 6d / `unless-stopped` | `node` | `false` | **`true`** | `[ALL]` / none | `no-new-privileges:true` / `docker-default` | `512 MiB` / `1.0` / `128` | `10m × 5` | `wood-app-net` (`172.18.0.5`); `127.0.0.1:5002→3000` | None (tmpfs caches `noexec,nosuid`) |
| `admin-elance-back` | `acya-app-admin-api` | Up 7d / `unless-stopped` | `10001:10001` | `false` | **`true`** | `[ALL]` / none | `no-new-privileges:true` / `docker-default` | `1 GiB` / `1.5` / `256` | `10m × 5` | `wood-app-net` (`172.18.0.4`); `127.0.0.1:8082→80` | `wood-app.api/db` (`ro`), `/opt/acya-backup/state` (`ro`), DP/welcome/backups vols |
| `8cdff3364501_wood-app-postgres` | `postgres:15-alpine` | Up 2mo (healthy) / `unless-stopped` | *(default root→`postgres`)* | `false` | `false` | **none** / none | **none** / `docker-default` | **UNLIMITED** (`0` / `0` / none) | **NONE** | `wood-app-net` (`172.18.0.2`); **no published ports** | Bind: `.../postgres-data-new_2026_04_22` (`rw`), `.../db` (`ro`) |
| `postgres-n8n` | `postgres:15-alpine` | Up 2mo (healthy) / `unless-stopped` | *(default root→`postgres`)* | `false` | `false` | **none** / none | **none** / `docker-default` | **UNLIMITED** (`0` / `0` / none) | `20m × 3` | `acya_n8n_network` (`172.19.0.2`); **no published ports** | Vol: `postgres_n8n` (`rw`) |
| `n8n` | `docker.n8n.io/n8nio/n8n:latest` | Up 10d / `unless-stopped` | `node` | `false` | `false` | **none** / none | **none** / `docker-default` | **UNLIMITED** (`0` / `0` / none) | `50m × 5` | **Dual-homed:** `wood-app-net` (`172.18.0.7`) + `acya_n8n_network` (`172.19.0.3`); `127.0.0.1:5678→5678` | Vol: `n8n_data` (`rw`) |
| `acya-restore-test-pg` | `postgres:15-alpine` | **Up 7 weeks** / `no` | *(default root→`postgres`)* | `false` | `false` | **none** / none | **none** / `docker-default` | `2 GiB` / `2.0` / none | **NONE** | `acya-restore-net` (`172.20.0.2`, `Internal=true`); **no ports** | Vol: `acya-restore-test-data` (`rw`) |
| `acya-restore-n8n-pg` | `postgres:15-alpine` | **Up 7 weeks** / `no` | *(default root→`postgres`)* | `false` | `false` | **none** / none | **none** / `docker-default` | `1.5 GiB` / `1.5` / none | **NONE** | `acya-restore-n8n-net` (`172.21.0.2`, `Internal=true`); **no ports** | Vol: `acya-restore-n8n-data` (`rw`) |

*All 9 containers use default `PidMode=""` (isolated PID namespace) and `IpcMode="private"`. Zero containers mount `/var/run/docker.sock`.*

### Answers to Container Security Questions

1. **Non-root:** Yes for all 5 app/automation containers (`node` / `10001:10001`). The 4 PostgreSQL containers start as root in the Alpine entrypoint and drop to `postgres` for PID 1 (`postgres`), which is standard for `postgres:15-alpine`.
2. **Privileged containers:** **None (`0/9`).**
3. **Resource limits:** Configured on `elance-app-*`, `admin-elance-*`, and restore-test containers; **missing** on `8cdff3364501_wood-app-postgres`, `postgres-n8n`, and `n8n`.
4. **`cap_drop: [ALL]`:** Configured on all 4 ACYA app containers; **missing** on all 4 Postgres containers and `n8n`. *(Note: PostgreSQL official entrypoint requires `CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `SETGID`, `SETUID` if starting as root, or can run with `cap_drop: [ALL]` if launched directly with explicit `user: "70:70"` / fixed volume ownership.)*
5. **Read-only rootfs:** Configured on all 4 ACYA app containers (with scoped `tmpfs` mounts); **not configured** on PostgreSQL or `n8n`. *(Compatibility note: PostgreSQL requires writable `/var/run/postgresql`, `/tmp`, and `PGDATA`; read-only rootfs is feasible only with explicit `tmpfs` mounts for runtime sockets/temp files. `n8n` requires writable `/home/node/.n8n` and `/tmp`.)*
6. **`no-new-privileges`:** Enabled on all 4 ACYA app containers; **missing** on all 4 Postgres containers and `n8n`.
7. **AppArmor:** Enforced (`docker-default`) on **all 9/9 containers**.
8. **Docker socket exposure:** **None (`0/9`).**
9. **Unnecessary public ports:** **None** — all published container ports bind exclusively to `127.0.0.1`.
10. **Network isolation:** Generally good (`acya_n8n_network` isolates `postgres-n8n`, internal bridges isolate restore-test DBs), **except** `n8n` is dual-homed into `acya-app_wood-app-network` (allowing `n8n` network reachability to primary `wood-app-postgres:5432` and APIs) and `acya-app_wood-app-network` places both frontends, both APIs, and the primary DB on one flat bridge (`Internal=false`).

---

## 7. PostgreSQL Security and Exposure

### Deployment & Configuration Profile

| Property | Primary (`8cdff3364501_wood-app-postgres`) | Automation (`postgres-n8n`) | Restore Test (`acya-restore-test-pg`, `acya-restore-n8n-pg`) |
| :--- | :--- | :--- | :--- |
| Deployment | Docker container (no host `postgresql.service`) | Docker container | 2 Docker containers (left running 7 weeks) |
| Version | `PostgreSQL 15.18` (Alpine musl, x86_64) | `PostgreSQL 15.18` (Alpine) | `PostgreSQL 15.18` (Alpine) |
| Listening / Port | `listen_addresses = *`, `port = 5432` (inside netns) | Internal `5432/tcp` (role `postgres` absent; SQL skipped without credentials) | Internal `5432/tcp` |
| Published Host Ports | **None** (`Ports={}`) | **None** (`Ports={}`) | **None** (`Ports={}`) |
| Docker Network | `acya-app_wood-app-network` (`172.18.0.2`) | `acya_n8n_network` (`172.19.0.2`) | `acya-restore-net` (`172.20.0.2`), `acya-restore-n8n-net` (`172.21.0.2`) — both `Internal=true` |
| Data Storage | Host bind mount `/home/ubuntu/acya-app/wood-app.api/postgres-data-new_2026_04_22` (`176 MiB`, ext4 `/dev/sda1`, `PGDATA=.../pgdata`) | Named volume `postgres_n8n` (`/dev/sda1`) | Named volumes `acya-restore-test-data`, `acya-restore-n8n-data` |
| Databases (non-template) | `postgres`, `wood-app-db`, `app-db-bo` | `n8n_db` (per backup manifest) | Restore verification copies |
| SSL / Auth / Logging | `ssl = off`, `password_encryption = scram-sha-256`, `log_connections = off`, `log_disconnections = off` | Unverified via SQL (custom role, credentials not extracted) | Unverified via SQL |
| `pg_hba.conf` | `local`/`127.0.0.1`/`::1` = `trust`; `host all all all scram-sha-256` | Not read | Not read |
| Restart / Resource Limits | `unless-stopped`; **no Mem/CPU/PID/Log limits** | `unless-stopped`; **no Mem/CPU/PID limits**; logs `20m×3` | `no`; Mem/CPU limited; **no PID/Log limits** |

### Effective Exposure Determination

- **Publicly exposed?** **NO.**
- **Bound to localhost?** **NO** (no host port binding at all).
- **Accessible only inside Docker networks?** **YES.** Direct external routing to container IP `172.18.0.2` is blocked by three independent layers: (1) `iptables -t raw PREROUTING -d 172.18.0.2 ! -i br-667ea0710721 -j DROP`, (2) `DOCKER-USER -i ens3 -j DROP`, and (3) `DOCKER ! -i br-667ea0710721 -o br-667ea0710721 -j DROP`.
- **Noteworthy Internal Observations:**
  - Any container on `acya-app_wood-app-network` (including `elance-app-ui`, `admin-elance-front`, and dual-homed `n8n`) can reach `172.18.0.2:5432` over cleartext (`ssl = off`), authenticated via `scram-sha-256`.
  - An orphaned interactive `psql` + `more` process (`root`) was observed running inside `8cdff3364501_wood-app-postgres`.
  - Primary data directory is bind-mounted inside the application repository folder with a dated directory name (`postgres-data-new_2026_04_22`), and the container carries a legacy Compose v1 hash prefix (`8cdff3364501_`).

---

## 8. Node Exporter and Monitoring Exposure

### Verified Deployment & Configuration

| Property | Verified Evidence |
| :--- | :--- |
| Deployment Type | **Host systemd service** (`/etc/systemd/system/node_exporter.service`), enabled & active since `2026-09-22` (PID `3303007`) — **not** a Docker container |
| Version | `node_exporter 1.12.1` (Go `1.26.5`, built `2026-07-14`) |
| Service Hardening | Runs as `node_exporter:node_exporter` with `NoNewPrivileges=yes`, `ProtectSystem=strict`, `ProtectHome=yes`, `PrivateTmp=yes`, `PrivateDevices=yes`, `CapabilityBoundingSet=`, `ReadOnlyPaths=/` |
| Listening Socket | `<PROD_PUBLIC_IPV4>:9100` (IPv4 public interface address **only**; not `0.0.0.0`, not IPv6, not `wg0`) |
| Docker Port Publishing / DNAT | **None** — zero Docker DNAT or `docker-proxy` bindings for port `9100` |
| Host Firewall Treatment | `iptables` IPv4 `INPUT` policy `DROP`; single allow rule: `-A INPUT -s <ADMIN_VPS_PUBLIC_IPV4>/32 -p tcp --dport 9100 -m comment --comment "node_exporter: allow monitoring VPS" -j ACCEPT` |
| TLS / Authentication | **NONE** — no `--web.config.file` flag in `ExecStart` (cleartext HTTP, unauthenticated) |
| Active Scrape Verification | `ss -tnp 'sport = :9100'` confirmed an active **`ESTAB`** TCP connection: `<PROD_PUBLIC_IPV4>:9100 ← <ADMIN_VPS_PUBLIC_IPV4>:48826` *(explains why the `NEW` packet counter on the Nov 30-reloaded `dport 9100` rule showed `0`: Prometheus reuses a persistent HTTP keep-alive socket matched by `RELATED,ESTABLISHED`)* |
| Existing WireGuard Interface | `wg0` (`10.200.0.2/24`) exists, but peers with `<WG0_PEER_PUBLIC_IPV4>` — **not** the Admin VPS |

### Required Exposure Classification

**Classification: `RESTRICTED BY FIREWALL`**

**Supporting Evidence:**
- `TCP/9100` is **not** `PUBLICLY EXPOSED` to arbitrary internet hosts: IPv4 `INPUT` defaults to `DROP` with a single `/32` source allow rule restricted strictly to `<ADMIN_VPS_PUBLIC_IPV4>/32`, IPv6 is neither bound nor permitted, and no Docker DNAT rule bypasses `INPUT`.
- However, it is **not** `PRIVATE NETWORK ONLY` or `LOOPBACK ONLY`: `node_exporter` binds directly to the public IPv4 address `<PROD_PUBLIC_IPV4>:9100`, and live socket evidence proves Admin Prometheus (`<ADMIN_VPS_PUBLIC_IPV4>`) actively scrapes metrics across the public Internet in **unencrypted, unauthenticated HTTP**.

---

## 9. Backup and Recovery Readiness

### Verified Backup Architecture (No Backup/Restore/Prune Commands Executed)

| Component | Verified State |
| :--- | :--- |
| Tooling | Custom ACYA Phase 11B runner (`/opt/acya-backup/bin/acya-backup-runner`, `v2.0.0`) + **Restic `0.19.1`** (`/usr/local/bin/restic`) |
| Schedule / Timer | `acya-backup-runner.timer` (`enabled`, `active (waiting)`) with drop-in `10-schedule.conf`: daily at **`02:30:00 UTC`** (`03:30 Africa/Tunis`); next trigger `2026-12-08 02:30:00 UTC` |
| Service Hardening | `acya-backup-runner.service` runs as `root` with `UMask=0077`, `NoNewPrivileges=yes`, `PrivateTmp=yes`, `ProtectSystem=strict`, explicit `ReadWritePaths`/`ReadOnlyPaths`, `flock` lock file |
| Latest Successful Backup | **`2026-12-07T02:30:00Z` → `2026-12-07T02:30:37Z`** (`36.4s`, `outcome: success`, `exitCode: 0`, snapshot `8c1bd482...`) |
| Backup Freshness | **~9.5 hours old** at audit time (`2026-12-07T12:05Z`) — fresh (< 24h SLA) |
| Post-Backup Verification | Stage `verification` succeeded (`6.3s`); manifest presence, readability, parsing, and SHA-256 integrity verified |
| Database Backup Mechanism | Logical exports (`pg_dump`/`pg_dumpall` with globals) from `8cdff3364501_wood-app-postgres` (`wood-app-db` `6.24 MB`, `app-db-bo` `833 B`, **16/16 tenant schemas** verified against registry) and `postgres-n8n` (`n8n_db` `590 KB`); restore-test containers explicitly excluded |
| File Scope | `storage/private/mobile` (`740 MiB`), `n8n_data` volume, `docker-compose*.yml`, `/etc/nginx`, `/etc/letsencrypt`, `.env`, `.env.n8n`, `storage/secrets` (33 files, `774.8 MB` staged; `3.06 MB` packed delta transferred) |
| Storage Separation | Remote SFTP (`sshPort: 22`, `remoteRepositoryPath: /data/backups/restic`, repo version 2) on a separate host — verified to match `<ADMIN_VPS_PUBLIC_IPV4>` (Admin/Storage VPS) |
| Credential Hygiene | `/etc/acya-backup/` (`0700 root:root`), `.restic_password` & SSH key (`0600 root:root`), `scheduler-secret.token` (`0600 root:root`); **no credentials read or exposed** |
| Retention Policy | **Not configured on Production** (only `logRetentionDays: 90` for local logs is defined in `backup.json`; Restic forget/prune policy is presumably enforced on the remote storage server and could not be verified from Production) |

### Operational Observations & Gaps in Backup Infrastructure
1. **Stale Shared Restic Locks:** `last-success.json` records **`4` stale shared locks** (`stale_shared_lock_present` warnings, tolerated via `allowStaleShared: true`). Stale locks can block exclusive repository maintenance (`forget`/`prune`/`check`) on the storage server.
2. **Missing File Source (`support`):** `elance-app-api` mounts `/home/ubuntu/acya-app/storage/private/support` (`rw`, currently `4.0K`), which is **not** listed in `backup.json` `fileSources`.
3. **Scheduler Daemon (`TCP/9095`):** `acya-scheduler-daemon.service` runs as **`root:root`** with `ReadWritePaths=/etc/systemd/system`, listening on `0.0.0.0:9095`. While `iptables` restricts TCP/9095 to `172.18.0.0/16` and `<ADMIN_VPS_PUBLIC_IPV4>/32`, the blanket `-A INPUT -i wg0 -j ACCEPT` rule also exposes TCP/9095 to the `wg0` (`10.200.0.1`) peer.
4. **Secondary Offsite Redundancy:** Backups are off-host relative to Production (stored on the Admin/Storage VPS), but whether a third offsite/immutable copy exists beyond the Admin VPS cannot be verified from Production.

---

## 10. WireGuard Compatibility Assessment

Planned architecture: **Admin VPS `10.10.0.1/24` ↔ Production VPS `10.10.0.2/24`**.

### Read-Only Discovery Evidence

| Check | Verified State |
| :--- | :--- |
| Kernel Module & Tools | `wireguard` kernel module loaded (`lsmod`); `wireguard-tools 1.0.20210914-1.1ubuntu2` installed |
| Existing Interface | **`wg0` ALREADY EXISTS** (`10.200.0.2/24`, listening on **UDP `49299`**) |
| Existing Peer (`wg show`) | 1 peer (`<REDACTED_WG_PUBKEY>`), endpoint `<WG0_PEER_PUBLIC_IPV4>:51820`, `allowed ips: 10.200.0.1/32`, latest handshake `1d 23h 53m ago`, `776 KiB rx / 27.67 MiB tx`, `persistent keepalive: 25s` |
| Systemd Persistence | `wg-quick@wg0.service` is **`disabled` and `inactive (dead)`** — `wg0` was started outside systemd and **will not survive a reboot** |
| Config Metadata (`/etc/wireguard/`) | Directory `0700 root:root`; files `ovh_private.key` (`0600`), `ovh_public.key` (`0644`), `wg0.conf` (`0600`) — **contents NOT read** |
| Firewall Rules | IPv4 & IPv6 `INPUT` allow `udp --dport 49299`; IPv4 `INPUT` has blanket `-A INPUT -i wg0 -j ACCEPT` |

### Compatibility & Conflict Analysis

| Assessment Question | Finding |
| :--- | :--- |
| Does WireGuard already exist? | **YES (`wg0` on `10.200.0.2/24`, UDP `49299`)**, serving an unrelated external peer (`10.200.0.1/32`). |
| Does `10.10.0.0/24` conflict with existing routes? | **NO.** Existing subnets are `10.200.0.0/24` (`wg0`) and `172.17–21.0.0/16` (Docker). Zero overlap. |
| Do Docker networks overlap with `10.10.0.0/24`? | **NO.** All Docker networks use `172.17.0.0/16` through `172.21.0.0/16`. |
| Does the proposed port (`UDP/49299`) conflict? | **YES — DIRECT CONFLICT.** UDP `49299` is already bound by `wg0` (`0.0.0.0:49299` & `[::]:49299`). |
| Is the proposed Admin ↔ Prod tunnel feasible? | **YES**, provided a **separate interface (`wg1`, `10.10.0.2/24`) on a distinct UDP port** (e.g., `51820` or `49300`) is used — OR Admin is added as a second peer on `wg0` (which would require abandoning `10.10.0.0/24` and sharing trust domain with `10.200.0.1`). **Dedicated `wg1` is strongly recommended** to isolate monitoring/admin traffic from the existing `wg0` peer. |
| Can Node Exporter bind to the WireGuard IP? | **YES.** Changing `--web.listen-address=10.10.0.2:9100` in `node_exporter.service` (with `After=wg-quick@wg1.service` / `Requires=wg-quick@wg1.service`) is straightforward once `wg1` is persistent. |
| Can public `TCP/9100` exposure be removed? | **YES.** After Prometheus migrates to `10.10.0.2:9100`, `<PROD_PUBLIC_IPV4>:9100` listener and the `iptables` public-IP `dport 9100` rule can be completely removed. |

---

## 11. Original Findings Reassessment

### Status Matrix

| Finding / Area | Status | Evidence Summary |
| :--- | :--- | :--- |
| **SEC-01:** Cleartext Production HTTP scrape | **CONFIRMED** | Active `ESTAB` TCP connection `<PROD_PUBLIC_IPV4>:9100 ← <ADMIN_VPS_PUBLIC_IPV4>:48826`; `node_exporter` has no `--web.config.file` (no TLS, no auth). |
| **SEC-05:** Missing `auditd` / Wazuh coverage | **CONFIRMED** | Neither `auditd`, `wazuh-agent`, `ossec`, nor any log shipper (`alloy`/`promtail`/`vector`/`filebeat`) is installed (`rsyslog` only). |
| **Production TCP/9100 public exposure** | **NOT CONFIRMED** *(as open to `0.0.0.0/0`)* / **PARTIALLY CONFIRMED** *(public-IP cleartext transport)* | Classified `RESTRICTED BY FIREWALL`: `iptables` default-`DROP` permits TCP/9100 **only** from `<ADMIN_VPS_PUBLIC_IPV4>/32`. Not publicly open, but bound to public IP without TLS. |
| **SSH hardening** | **PARTIALLY VERIFIED** | Key-only auth & `PermitRootLogin no` & `X11Forwarding no` are effective, **but** conflicting `50-cloud-init.conf` (`PasswordAuthentication yes`), no `AllowUsers`, `ClientAliveInterval 0`, and default `MaxAuthTries`/`LoginGraceTime` remain. |
| **Firewall verification gaps** | **NOT CONFIRMED** *(posture now verified)* | Live + persisted `iptables-nft`/`ip6tables-nft` verified (default `DROP`, `DOCKER-USER` external drop, `raw` anti-spoofing). Remaining gaps: blanket `-i wg0 ACCEPT` and IPv6/Nginx mismatch. |
| **Docker container hardening** | **PARTIALLY VERIFIED** | 4/4 core ACYA app containers are strongly hardened; 5/9 containers (4 Postgres + `n8n`) lack `CapDrop`, `no-new-privileges`, and (for 3 of them) resource limits; `wood-app-postgres` lacks log rotation; 2 restore-test containers left running 7 weeks. |
| **PostgreSQL network exposure** | **NOT CONFIRMED** *(no public exposure)* | Zero host ports published; Docker & `iptables`/`raw` block external access. Internal gaps: `ssl = off`, `log_connections = off`, flat bridge with `n8n`/frontends. |
| **Backup / recovery verification** | **PARTIALLY VERIFIED** | Fresh (`9.5h`), verified off-host Restic backups to Admin/Storage VPS confirmed; retention/pruning policy, offsite 3-2-1 copy, and restore drill status cannot be verified from Production; 4 stale shared locks present. |
| **WireGuard readiness** | **PARTIALLY VERIFIED** *(collision identified)* | Kernel support & `10.10.0.0/24` subnet are clean, **but** `wg0` and UDP `49299` are already occupied by an active non-persistent tunnel to another peer. |

### Structured Separation of Facts, Findings, Risks, Recommendations, and Decisions

#### 1. Verified Facts
- Target host is `vps-1d2bffb5` (6 vCPU, 11 GiB RAM, 8.1 GiB available, 67 GiB free on `/dev/sda1`, Ubuntu 25.04, uptime 151d).
- `iptables-nft`/`ip6tables-nft` + `netfilter-persistent` enforce default-`DROP` `INPUT`/`FORWARD` and `DOCKER-USER` external drops; UFW is absent.
- `node_exporter 1.12.1` runs as a sandboxed host service on `<PROD_PUBLIC_IPV4>:9100`, firewall-restricted to `<ADMIN_VPS_PUBLIC_IPV4>/32`, actively scraped over cleartext HTTP.
- SSH effectively enforces pubkey-only auth and `PermitRootLogin no`; Fail2Ban (`sshd`, `nftables`) and AppArmor (`docker-default` on all 9 containers) are active.
- PostgreSQL `15.18` runs only in containers with zero published host ports and `ssl = off`.
- Restic `0.19.1` daily backups succeeded `2026-12-07T02:30:37Z` over SFTP to the Admin/Storage VPS.
- WireGuard `wg0` (`10.200.0.2/24`, UDP `49299`) is active for peer `10.200.0.1/32` with `wg-quick@wg0.service` disabled.

#### 2. Security Findings
- **High — Cleartext public-network metrics scraping (SEC-01):** `node_exporter` serves unencrypted/unauthenticated metrics over public IPv4 to Admin VPS.
- **High — Unrestricted VPN `INPUT` rule (`-A INPUT -i wg0 -j ACCEPT`):** Existing external peer `10.200.0.1` has firewall access to all host ports, including `root`-owned `acya-scheduler-daemon` (`TCP/9095`) and `sshd` (`TCP/22`).
- **High — Missing host audit & intrusion detection (SEC-05):** No `auditd`, no Wazuh/OSSEC, no centralized log shipping.
- **Medium — Unhardened database & automation containers:** `8cdff3364501_wood-app-postgres`, `postgres-n8n`, and `n8n` lack `CapDrop`, `no-new-privileges`, and resource limits; `n8n` runs `:latest` and bridges `acya_n8n_network` with `acya-app_wood-app-network`.
- **Medium — Host OS End-of-Life:** Ubuntu 25.04 (`Plucky Puffin`) passed standard EOL (Jan 2026), creating unpatched kernel/userland vulnerability exposure.
- **Medium — PostgreSQL internal security gaps:** `ssl = off`, `log_connections = off`, `log_disconnections = off`, and flat network reachability from frontend/`n8n` containers.
- **Low — SSH hygiene gaps:** Conflicting `50-cloud-init.conf` (`PasswordAuthentication yes`), missing `AllowUsers`, `ClientAliveInterval 0`, default `MaxAuthTries 6`.

#### 3. Operational Risks
- **WireGuard collision risk:** Deploying Phase 2 onto `wg0` or UDP `49299` would break the existing `10.200.0.1` VPN tunnel; conversely, a host reboot will drop `wg0` because `wg-quick@wg0` is disabled.
- **Disk/OOM exhaustion risk:** `8cdff3364501_wood-app-postgres` has no memory limit and no Docker log rotation (`json-file` unbounded); `/etc/docker/daemon.json` is absent.
- **Leftover restore-test containers:** `acya-restore-test-pg` and `acya-restore-n8n-pg` have run for 7 weeks (`Restart=no`) consuming RAM/processes with up to `3.5 GiB` combined cap.
- **Backup repository lock drift:** 4 stale shared locks in Restic repo may block remote prune/check jobs; `storage/private/support` is not backed up.
- **SSH tunnel breakage risk:** Active `sshd-session` forwarding (`127.0.0.1:10808`) indicates `AllowTcpForwarding no` could break remote developer/admin tooling if applied blindly.

#### 4. Recommendations (Deferred — Not Executed)
- **WireGuard (Phase 2):** Deploy a dedicated `wg1` (`10.10.0.2/24`) on a free UDP port (e.g., `51820` or `49300`), enable `wg-quick@wg1.service`, add narrowly scoped `iptables` rules (`-i wg1 -s 10.10.0.1/32 -p tcp --dport 9100 -j ACCEPT`), rebind `node_exporter` to `10.10.0.2:9100`, and remove the public-IP `9100` rule.
- **Existing `wg0`:** Audit the owner/purpose of peer `10.200.0.1`, restrict `-i wg0` firewall access to required ports only, and enable `wg-quick@wg0.service` if it must survive reboots.
- **SSH:** Remove/neutralize `50-cloud-init.conf`, add `AllowUsers ubuntu`, set `ClientAliveInterval 300`, `MaxAuthTries 3`, `LoginGraceTime 60`; preserve `AllowTcpForwarding` (or restrict via `Match`) until IDE/tunnel requirements are confirmed.
- **Docker & Postgres:** Stop/remove idle 7-week restore-test containers when confirmed unused; add memory/CPU/PID limits, log rotation, and `no-new-privileges` to Postgres & `n8n`; pin `n8n` to an explicit version tag; add `/etc/docker/daemon.json` log defaults; consider dedicated backend DB network and internal Postgres TLS.
- **Backups:** Inspect/clear stale shared locks on the storage server, verify remote retention/prune schedule, and evaluate adding `storage/private/support` to `backup.json`.
- **OS & Logging (Pre-Phase 3):** Plan an OS upgrade path from EOL Ubuntu 25.04 to an LTS release (e.g., Ubuntu 24.04 LTS or 26.04 LTS) before/alongside installing `auditd` and centralized log shipping agents.

#### 5. Items Requiring Human Decisions
1. **WireGuard topology:** Dedicated `wg1` (`10.10.0.2/24`, new UDP port) vs. adding Admin VPS as a peer on existing `wg0` (`10.200.0.0/24`).
2. **Existing `wg0` peer (`10.200.0.1`):** Confirm ownership/purpose, required ports (replace blanket `ACCEPT`), and whether `wg-quick@wg0` should be enabled at boot.
3. **Backup scheduler (`TCP/9095`):** Decide whether Admin → Production calls to `9095` should also migrate onto the private WireGuard interface.
4. **Restore-test containers:** Confirm whether `acya-restore-test-pg` and `acya-restore-n8n-pg` (running 7 weeks) are still needed or ready for decommission.
5. **SSH forwarding:** Confirm whether `AllowTcpForwarding` and `AllowAgentForwarding` are required for ongoing operations/remote IDE sessions.
6. **Ubuntu 25.04 EOL remediation:** Decide maintenance window and upgrade strategy (in-place upgrade vs. LTS migration).

---

## 12. Remaining Unverified Items

The following items could not be verified from `vps-1d2bffb5` under strict read-only constraints:

1. **Admin VPS Prometheus `prometheus.yml` & scrape interval/targets** (resides on `vps-b92b4ae6`; active scrape was verified via socket state on Production).
2. **Remote Restic retention/forget/prune policy, storage disk headroom, and offsite 3-2-1 replication** (resides on the Admin/Storage VPS).
3. **Recency and outcome of full end-to-end disaster recovery restore drills** (restore-test containers exist and have been up 7 weeks, but drill logs on Admin/Storage were not inspected).
4. **Contents of `/etc/wireguard/wg0.conf` and ownership/purpose of peer `10.200.0.1`** (intentionally not read to avoid touching private key material).
5. **Internal SQL configuration of `postgres-n8n`** (`role "postgres"` does not exist; credentials were intentionally not extracted).
6. **Authentication implementation inside `acya-scheduler-daemon` (`TCP/9095`)** (token file exists with `0600` permissions; daemon source/token not inspected).
7. **Apt package update / CVE patch backlog on Ubuntu 25.04** (no `apt update` or mutating package checks run).
8. **Nginx virtual host TLS cipher suites, HSTS, and certificate expiry dates** (outside core Phase A–I scope; Nginx confirmed active on IPv4 80/443).

---

## 13. Phase 1 / Phase 2 / Phase 3 Readiness Assessment

### Explicit Answers to the 10 Readiness Questions

1. **Is Production firewall posture verified?**  
   **YES (with caveats).** Persisted `iptables-nft`/`ip6tables-nft` default-`DROP` rules and `DOCKER-USER`/`raw` Docker isolation are verified. Caveat: blanket `-i wg0 ACCEPT` needs tightening.
2. **Is TCP/9100 publicly exposed?**  
   **NO to the general public (`RESTRICTED BY FIREWALL` to `<ADMIN_VPS_PUBLIC_IPV4>/32`),** but it binds to `<PROD_PUBLIC_IPV4>` and carries **unencrypted, unauthenticated HTTP** over the public Internet.
3. **Is SSH sufficiently hardened?**  
   **PARTIALLY.** Core authentication is hardened (pubkey-only, root disabled, X11 disabled), but `50-cloud-init.conf` conflict, missing `AllowUsers`, `ClientAliveInterval 0`, and default retry/grace timers remain.
4. **Are Docker containers appropriately isolated?**  
   **PARTIALLY.** Core 4 ACYA app containers are well-hardened; DB and `n8n` containers lack `CapDrop`, `no-new-privileges`, and resource/log limits, `n8n` bridges two networks, and two 7-week restore-test containers remain running.
5. **Is PostgreSQL protected from public access?**  
   **YES** at the network/firewall layer (zero published host ports, blocked by `raw` + `DOCKER-USER` + `DOCKER`). Internal hardening (`ssl = off`, no connection logging, flat app bridge) remains to be improved.
6. **Are backups sufficiently recent and independently stored?**  
   **YES for recency (`~9.5h` old) and off-host placement (Admin/Storage VPS); PARTIALLY VERIFIED overall** because remote retention/pruning and offsite 3-2-1 copies could not be verified from Production, 4 stale shared locks exist, and `storage/private/support` is excluded.
7. **Is WireGuard implementation feasible?**  
   **YES, with design adjustment.** Kernel/tools are ready and `10.10.0.0/24` has zero subnet conflict, **but** `wg0` and UDP `49299` are already occupied; a dedicated `wg1` interface + free UDP port is required.
8. **What must be fixed before Phase 2 (WireGuard implementation)?**  
   - Decide `wg1` + distinct UDP port (recommended) vs. shared `wg0`.
   - Audit existing `wg0` (`10.200.0.1`), restrict blanket `-i wg0 ACCEPT`, and clarify `wg-quick@wg0` boot persistence.
   - Define least-privilege `iptables` rules for `wg1` (allowing only `10.10.0.1/32 → 10.10.0.2:9100`, persisted via `netfilter-persistent`) and plan zero-gap Prometheus cutover.
9. **What must be fixed before Phase 3 (Centralized logging)?**  
   - Complete Phase 2 WireGuard private transport for log shipping.
   - Resolve Ubuntu 25.04 EOL repository/patching status before installing `auditd` and log shipping agents.
   - Configure Docker log rotation on `8cdff3364501_wood-app-postgres` and `/etc/docker/daemon.json`, and enable PostgreSQL connection/disconnection logging if required.
10. **Are there any risks that could affect Production availability?**  
    **YES:** (a) overwriting existing `wg0`/UDP `49299` or rebooting while `wg-quick@wg0` is disabled; (b) unbounded memory/CPU/JSON logs on primary `wood-app-postgres`; (c) Ubuntu 25.04 EOL status; (d) 7-week leftover restore-test containers consuming capacity; (e) 4 stale Restic locks affecting repo maintenance; (f) breaking active SSH forwarding (`127.0.0.1:10808`) if `AllowTcpForwarding` is disabled without review.

### Separate Phase Readiness Classifications

| Phase | Readiness Classification | Rationale |
| :--- | :--- | :--- |
| **Phase 1 — Admin Monitoring Hardening** | **READY (No Production Blockers)** | Production `node_exporter` is already firewall-restricted to `<ADMIN_VPS_PUBLIC_IPV4>/32` and actively scraped; Admin-side hardening can proceed independently as long as Admin's outbound source IP to Production does not change before Phase 2. |
| **Phase 2 — WireGuard Implementation** | **CONDITIONALLY READY — BLOCKED ON DESIGN DECISION** | Technically feasible (module/tools present, `10.10.0.0/24` conflict-free), **blocked** until human approval resolves the `wg0` / UDP `49299` collision (dedicated `wg1` + new UDP port) and scopes `wg0`/`wg1` firewall rules. |
| **Phase 3 — Centralized Logging** | **NOT READY** | Depends on Phase 2 private WireGuard transport, installation of missing `auditd` and log agent, Docker log rotation for primary PostgreSQL, and resolution of Ubuntu 25.04 EOL package/support risk. |

---

## 14. Commands Executed

All commands executed were non-interactive and strictly read-only:

- **Phase A (Host Identity & Capacity):** `hostnamectl`, `hostname -f`, `uname -a`, `id`, `uptime`, `nproc`, `lscpu`, `free -h`, `swapon --show`, `df -hT`, `lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINTS`, `findmnt`, `date -u`, `cat /etc/os-release`, `git status -s`, `ls -la /home/ubuntu/acya-app/*.md`, `ls -la /home/ubuntu/acya-app/docs/audits/`
- **Phase B (Firewall & Network):** `sudo -n ufw status verbose`, `sudo -n nft list ruleset`, `sudo -n iptables -S`, `sudo -n ip6tables -S`, `sudo -n iptables -t nat -S`, `sudo -n ip6tables -t nat -S`, `sudo -n iptables -t raw -S`, `sudo -n ss -tulpn`, `sudo -n ss -tnp 'sport = :9100 or sport = :9095'`, `ip -br address`, `ip route`, `ip -6 route`, `systemctl status netfilter-persistent iptables-persistent nftables --no-pager`, `sudo -n ls -la /etc/iptables/ /etc/nftables.conf`, redacted `grep` of `/etc/iptables/rules.v4` and `rules.v6`
- **Phase C (SSH):** `sudo -n sshd -T` (filtered), `sudo -n sshd -T -C user=ubuntu,host=localhost,addr=127.0.0.1` (filtered), `sudo -n ls -la /etc/ssh/sshd_config.d/`, `sudo -n grep -vE '^\s*(#|$)' /etc/ssh/sshd_config` and `/etc/ssh/sshd_config.d/*`, `sudo -n systemctl status ssh ssh.socket --no-pager`, key-count/type metadata check on `authorized_keys` (no key contents read), `awk` on `/etc/passwd`
- **Phase D (Fail2Ban & AppArmor):** `sudo -n fail2ban-client status`, `sudo -n fail2ban-client status sshd`, `sudo -n fail2ban-client get sshd actions`, `sudo -n fail2ban-client get sshd <param>`, `sudo -n systemctl status fail2ban --no-pager`, `sudo -n grep` on `/etc/fail2ban/jail.local` and `jail.d/*`, `sudo -n aa-status`, `sudo -n systemctl status apparmor --no-pager`
- **Phase E (Docker):** `sudo -n docker version`, `sudo -n docker info`, `sudo -n docker ps -a`, `sudo -n docker network ls`, `sudo -n docker volume ls`, `sudo -n docker system df`, `sudo -n cat /etc/docker/daemon.json`, `sudo -n docker inspect` (explicit allowlisted fields only — `.Config.Env` excluded), `sudo -n docker network inspect`
- **Phase F (PostgreSQL):** `systemctl status postgresql --no-pager`, `which psql`, `sudo -n docker exec <pg> postgres --version`, `sudo -n docker exec <pg> ps`, `sudo -n docker exec -u postgres 8cdff3364501_wood-app-postgres psql -w -U postgres` (`SELECT version();`, `SHOW listen_addresses;`, `SHOW port;`, `SHOW ssl;`, `SHOW max_connections;`, `SELECT datname FROM pg_database WHERE datistemplate = false;`, `SHOW data_directory;`, `SHOW password_encryption;`, `SHOW log_connections;`, `SHOW log_disconnections;`), `grep` on `pg_hba.conf`, `df -hT` and `du -sh` on Postgres data dir
- **Phase G & SEC-05 (Monitoring, Scheduler, Audit):** `sudo -n systemctl status/cat node_exporter`, `ps -fp 3303007`, `/usr/local/bin/node_exporter --version`, `ps -fp 3600260`, `sudo -n systemctl status acya-scheduler-daemon.service`, `sudo -n systemctl status nginx --no-pager`, `sudo -n systemctl status auditd wazuh-agent ossec --no-pager`, `which auditctl auditd`, `dpkg -l` (filtered)
- **Phase H (Backups):** `sudo -n systemctl list-timers --all`, `sudo -n systemctl list-unit-files` (filtered), `sudo -n find /opt/acya-backup -maxdepth 3 -ls`, `sudo -n ls -la /opt/acya-backup/state /etc/acya-backup/`, `sudo -n ls -lt /opt/acya-backup/logs/`, `which restic && restic version`, `sudo -n ls -la /etc/cron.*`, `crontab -l`, `sudo -n systemctl cat/status acya-backup-* acya-scheduler-daemon.service`, scrubbed Python JSON summary of `last-success.json`, `backup.json`, `scheduler-config.json`, boolean host-relation check for `transport.sshHost`, `du -sh /home/ubuntu/acya-app/storage/private/*`
- **Phase I (WireGuard):** `sudo -n wg show`, `sudo -n systemctl status wg-quick@wg0 --no-pager`, `sudo -n ls -la /etc/wireguard/` (metadata only), `lsmod | grep -i wireguard`, `dpkg -l | grep -i wireguard`, `sudo -n systemctl --failed --no-pager`

---

## 15. Strict Read-Only Compliance Attestation

I attest that Phase 0.5B on `vps-1d2bffb5` was executed in **strictly READ-ONLY mode**:

- **No configuration files** were modified.
- **No packages** were installed, removed, or upgraded.
- **No services or Docker containers** were started, stopped, restarted, reloaded, or recreated.
- **No Docker Compose** commands were executed.
- **No UFW, iptables, ip6tables, nftables, or Docker networking** changes were made.
- **No ports** were opened, closed, or altered.
- **No SSH, PostgreSQL, or WireGuard** configurations or interfaces were modified.
- **No database migrations or SQL write operations** were executed (read-only `SELECT`/`SHOW` queries only).
- **No backup, restore, prune, forget, or cleanup operations** were triggered.
- **No credentials, tokens, passwords, private keys, connection strings, environment variable values, tenant names, or public IP addresses** were exposed in this report.
- **Only this report file** (`ACYA_PRODUCTION_VPS_PHASE_0_5B_SECURITY_PREFLIGHT_REPORT.md`) was created.

**Mission status: STOPPED pending explicit human review and approval before any Phase 1, Phase 2, or remediation action.**
