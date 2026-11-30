# ACYA — Phase 1: Safe RAM & Systemd Journal Optimization Report

**Date:** 2026-11-26  
**Repository:** `/home/ubuntu/acya-app`  
**Reference Audit:** `docs/infrastructure/ACYA_VPS_RAM_STORAGE_OPTIMIZATION_AUDIT.md`  
**Status:** Completed & Verified (No Docker/App Restarts; Uncommitted)

---

## 1. Temporary Directories Inspected & Cleanup Results

All four target directories on RAM-backed `/tmp` (`tmpfs`) were inspected prior to removal for ownership, permissions, modification times, contents, open file handles (`fuser`), and process references (`ps aux`):

| Directory | Size | Owner / Mode | Mtime | Verified Contents | Open Handles / Active Refs | Action |
| :--- | ---: | :--- | :--- | :--- | :---: | :---: |
| `/tmp/acya_root_obj_bak` | `456 MiB` | `ubuntu:ubuntu` (`775`) | `2026-11-24 08:36` | Exclusively `.NET` `obj.root_bak_1795509330` & `bin.root_bak_1795509330` compiler intermediate directories moved from `wood` and `bo` during an earlier local build. Zero source files, zero DB backups, zero configs. | None | **Deleted** |
| `/tmp/wood-artifacts` | `270 MiB` | `ubuntu:ubuntu` (`775`) | `2026-11-26 17:01` | Temporary `.NET` `bin/` & `obj/` outputs from `-p:ArtifactsPath=/tmp/wood-artifacts`. | None | **Deleted** |
| `/tmp/next-16.4.6-pkgs` | `76 MiB` | `ubuntu:ubuntu` (`775`) | `2026-11-26 18:06` | 5 downloaded `.tgz` tarballs (`next`, `eslint-config-next`, `@next/env`, `@next/eslint-plugin-next`, `@next/swc-linux-x64-gnu`) already installed & cached. | None | **Deleted** |
| `/tmp/npm10` | `20 MiB` | `ubuntu:ubuntu` (`775`) | `2026-11-26 17:20` | Temporary staged `npm@10.9.2` CLI tarball and extracted directory. | None | **Deleted** |

- **Preserved:** All unrelated `/tmp` entries (`14 MiB` remaining, including active runtime sockets/locks) were left untouched.

---

## 2. Exact RAM Recovered (`/tmp` on `tmpfs`)

| Metric | Before Cleanup | After Cleanup | Net Change |
| :--- | ---: | ---: | ---: |
| **`/tmp` (`tmpfs`) Used** | `834 MiB` (`15%`) | **`14 MiB` (`1%`)** | **`-820 MiB`** |
| **`Shmem` (`/proc/meminfo`)** | `1,196,944 kB` (`1.14 GiB`) | **`374,272 kB` (`365.5 MiB`)** | **`-803.4 MiB` freed** |
| **`MemAvailable`** | `7,246,588 kB` (`6.91 GiB`) | **`8,073,808 kB` (`7.70 GiB`)** | **`+807.8 MiB` available** |
| **`MemFree`** | `1,873,996 kB` (`1.79 GiB`) | **`2,742,636 kB` (`2.62 GiB`)** | **`+848.3 MiB` free** |
| **`free -h` Used** | `4.5 GiB` | **`3.7 GiB`** | **`-0.8 GiB`** |

---

## 3. Systemd Journal Configuration & Disk Reclamation

- **Pre-existing Configuration:**
  - `/etc/systemd/journald.conf` contained only default commented settings (`[Journal]`).
  - `/etc/systemd/journald.conf.d/` did not exist.
  - Pre-existing journal usage: **`1.4 GiB`**.
- **Drop-In Created:** `/etc/systemd/journald.conf.d/size.conf` (`0644 root:root`):
  ```ini
  [Journal]
  SystemMaxUse=300M
  ```
- **Validation (`systemd-analyze cat-config systemd/journald.conf`):** Confirmed `SystemMaxUse=300M` active alongside existing `ForwardToSyslog=yes`.
- **Service Reload / Restart Note:**
  - `sudo systemctl reload systemd-journald` returned: `Job type reload is not applicable for unit systemd-journald.service` (Ubuntu 24.04 `systemd-journald.service` does not implement `ExecReload`).
  - Applied cleanly via `sudo systemctl restart systemd-journald` (`is-active` → `active`), which immediately enforced `SystemMaxUse=300M` on startup, followed by `sudo journalctl --vacuum-size=300M`.
- **Journal Size & Disk Reclaimed:**

| Metric | Before | After | Net Change |
| :--- | ---: | ---: | ---: |
| **`journalctl --disk-usage`** | `1.4 GiB` | **`258.5 MiB`** | **`~1.15 GiB` reclaimed** |
| **Root Disk (`/dev/sda1`)** | `29 GiB` used (`30%`) · `68 GiB` avail | **`28 GiB` used (`29%`) · `69 GiB` avail** | **`~1.15 GiB` freed** |

---

## 4. Safety & Scope Confirmation

- Zero Docker containers modified, rebuilt, or restarted.
- Zero PostgreSQL, SWAP, `sysctl`, application, or backup repository changes.
- Zero warnings or errors after `systemd-journald` restart (`active`).
- Report left uncommitted as instructed.
