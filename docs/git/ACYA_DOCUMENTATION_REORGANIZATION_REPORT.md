# ACYA — Documentation Reorganization & Root Cleanup Report

**Date:** 2026-11-30 (UTC)
**Repository:** `/home/ubuntu/acya-app`
**Branch / Upstream:** `main` → `origin/main` (`git@github.com:mak-cell-soft/acya-app.git`)
**Starting `HEAD`:** `15564828` (`docs(git): add Git consolidation and push report`)
**Reorganization Commit:** `cfbc7e9bd17261d1cefce5df5b727256272957b0` (`cfbc7e9b`)
**Operation Type:** Documentation-Only Reorganization & Root Cleanup (Zero Source Code, Production Configuration, Docker, or Database Modifications)
**Final Status:** **COMPLETED — Clean Repository Root & Synchronized with `origin/main`**

---

## 1. Files Reviewed (20 Root-Level Markdown Files)

A full read-only inventory of the repository root identified **20** Markdown files (`3` essential root documents and `17` historical investigation, assessment, plan, checklist, execution, deployment, recovery, and Git audit reports). No Docker Compose files, environment templates, scripts, backups, or application source files were relocated or modified.

---

## 2. Files Retained in Repository Root (3 Files)

| File | Classification | Rationale |
| :--- | :--- | :--- |
| `README.md` | **KEEP IN ROOT** | Primary repository overview and developer quick-start guide |
| `AGENT.md` | **KEEP IN ROOT** | Root agent entrypoint pointer |
| `AGENTS.md` | **KEEP IN ROOT** | Root multi-tenant architecture rules and agent operating instructions |

---

## 3. Files Moved and Their Destinations (17 Files via `git mv`)

| Original Root Path | Destination Path | Category | Classification |
| :--- | :--- | :--- | :--- |
| `ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md` | `docs/security/ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md` | Security Audit & Waves 1–4 Remediation | **MOVE TO DOCS** |
| `ACYA_PRODUCTION_SECURITY_REMEDIATION_CHECKLIST.md` | `docs/security/ACYA_PRODUCTION_SECURITY_REMEDIATION_CHECKLIST.md` | Security Remediation Status Matrix | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_SECURITY_ASSESSMENT.md` | `docs/security/ACYA_OMEGA_WAVE_5_SECURITY_ASSESSMENT.md` | Wave 5 Defense-in-Depth Assessment | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_IMPLEMENTATION_PLANS.md` | `docs/infrastructure/ACYA_OMEGA_WAVE_5_IMPLEMENTATION_PLANS.md` | Wave 5.1/5.3/5.4 Plans & Wave 5.2 Record | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_1_FIREWALL_EXECUTION_REPORT.md` | `docs/infrastructure/wave-5-1/ACYA_OMEGA_WAVE_5_1_FIREWALL_EXECUTION_REPORT.md` | Wave 5.1 Firewall Execution (`HIGH-02`) | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_3_CONTAINER_HARDENING_PLAN.md` | `docs/infrastructure/wave-5-3/ACYA_OMEGA_WAVE_5_3_CONTAINER_HARDENING_PLAN.md` | Wave 5.3 Hardening Plan (`MED-02`) | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_3_PHASE_AB_EXECUTION_REPORT.md` | `docs/infrastructure/wave-5-3/ACYA_OMEGA_WAVE_5_3_PHASE_AB_EXECUTION_REPORT.md` | Wave 5.3 Phases A & B Execution | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_3_PHASE_CD_FINAL_EXECUTION_CHECKLIST.md` | `docs/infrastructure/wave-5-3/ACYA_OMEGA_WAVE_5_3_PHASE_CD_FINAL_EXECUTION_CHECKLIST.md` | Wave 5.3 Phases C & D Pre-Execution Checklist | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_3_FINAL_READINESS_VERIFICATION.md` | `docs/infrastructure/wave-5-3/ACYA_OMEGA_WAVE_5_3_FINAL_READINESS_VERIFICATION.md` | Wave 5.3 Phases C & D Readiness Verification | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_3_PHASE_C_EXECUTION_REPORT.md` | `docs/infrastructure/wave-5-3/ACYA_OMEGA_WAVE_5_3_PHASE_C_EXECUTION_REPORT.md` | Wave 5.3 Phase C Execution (`wood-app-api`) | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_3_PHASE_D_EXECUTION_REPORT.md` | `docs/infrastructure/wave-5-3/ACYA_OMEGA_WAVE_5_3_PHASE_D_EXECUTION_REPORT.md` | Wave 5.3 Phase D Execution (`admin-elance-back`) | **MOVE TO DOCS** |
| `ACYA_HISTORICAL_PENDING_TRANSFERS_INVESTIGATION.md` | `docs/stock-transfers/ACYA_HISTORICAL_PENDING_TRANSFERS_INVESTIGATION.md` | Inter-Site Stock Transfers Investigation | **MOVE TO DOCS** |
| `ACYA_HISTORICAL_PENDING_TRANSFERS_IMPLEMENTATION_REPORT.md` | `docs/stock-transfers/ACYA_HISTORICAL_PENDING_TRANSFERS_IMPLEMENTATION_REPORT.md` | Inter-Site Stock Transfers Implementation | **MOVE TO DOCS** |
| `ACYA_HISTORICAL_PENDING_TRANSFERS_PRODUCTION_DEPLOYMENT_REPORT.md` | `docs/stock-transfers/ACYA_HISTORICAL_PENDING_TRANSFERS_PRODUCTION_DEPLOYMENT_REPORT.md` | Inter-Site Stock Transfers Deployment | **MOVE TO DOCS** |
| `ACYA_PASSWORD_RESET_EMAIL_REGRESSION_REPORT.md` | `docs/email/ACYA_PASSWORD_RESET_EMAIL_REGRESSION_REPORT.md` | Password Reset Regression Analysis | **MOVE TO DOCS** |
| `ACYA_TRANSACTIONAL_EMAIL_RECOVERY_REPORT.md` | `docs/email/ACYA_TRANSACTIONAL_EMAIL_RECOVERY_REPORT.md` | P0 Transactional Email Recovery | **MOVE TO DOCS** |
| `ACYA_GIT_CONSOLIDATION_AND_PUSH_REPORT.md` | `docs/git/ACYA_GIT_CONSOLIDATION_AND_PUSH_REPORT.md` | Git Consolidation & Push Audit | **MOVE TO DOCS** |

*Note:* Empty directories (such as `docs/infrastructure/vps-optimization/`) were intentionally not created because existing VPS optimization reports already reside in `docs/infrastructure/`.

---

## 4. Duplicate & Obsolete Document Review

Every relocated report was audited against existing `docs/` records and peer reports for duplication, superseding status, references, and unique technical evidence:

| Document(s) Reviewed | Assessment | Disposition |
| :--- | :--- | :--- |
| `ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md` vs. `docs/security/ACYA_SECURITY_AUDIT_REPORT.md` | Distinct milestones: `docs/security/ACYA_SECURITY_AUDIT_REPORT.md` is the `2026-11-14` pre-production audit; `ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md` is the `2026-11-30` (`ACYA-SEC-20261130`) production audit & Waves 1–4 remediation record. | **MOVE TO DOCS** (both preserved) |
| `ACYA_PRODUCTION_SECURITY_REMEDIATION_CHECKLIST.md` | Concise status companion matrix (`CRIT-01`..`CHK-03`) explicitly referenced by `ACYA_OMEGA_WAVE_5_3_FINAL_READINESS_VERIFICATION.md`. | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_IMPLEMENTATION_PLANS.md` | Contains Wave 5.1/5.3/5.4 plans and the **sole** execution record for Wave 5.2 (`MED-03` Next.js build hygiene & stale restore-test container cleanup). | **MOVE TO DOCS** |
| `ACYA_OMEGA_WAVE_5_3_CONTAINER_HARDENING_PLAN.md` & `ACYA_OMEGA_WAVE_5_3_PHASE_CD_FINAL_EXECUTION_CHECKLIST.md` | Pre-execution design and verification milestones followed by Phase AB/C/D execution reports; retain unique architectural rationale, resource limit matrices, and rollback procedures. | **MOVE TO DOCS** |
| `ACYA_HISTORICAL_PENDING_TRANSFERS_INVESTIGATION.md` & `..._IMPLEMENTATION_REPORT.md` | Preceded production deployment report; retain unique root-cause SQL analysis, endpoint PIN-authorization audit, and unit test verification evidence. | **MOVE TO DOCS** |
| `ACYA_PASSWORD_RESET_EMAIL_REGRESSION_REPORT.md` | Preceded `ACYA_TRANSACTIONAL_EMAIL_RECOVERY_REPORT.md`; retains unique full-stack read-only diagnostic evidence. | **MOVE TO DOCS** |
| **Candidates for Deletion** | **None (0 files)** — all 17 reports contain unique production or engineering evidence. | **ZERO DELETIONS** |

---

## 5. Updated Documentation References

All relative and file-path Markdown links affected by relocation were updated:

1. `docs/stock-transfers/ACYA_HISTORICAL_PENDING_TRANSFERS_INVESTIGATION.md` (line 14):
   - Updated `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs#L414-L428` → `../../wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs#L414-L428`
2. `docs/infrastructure/wave-5-3/ACYA_OMEGA_WAVE_5_3_FINAL_READINESS_VERIFICATION.md` (lines 12, 32, 49):
   - Updated `file:///home/ubuntu/acya-app/ACYA_OMEGA_WAVE_5_3_PHASE_CD_FINAL_EXECUTION_CHECKLIST.md` → `./ACYA_OMEGA_WAVE_5_3_PHASE_CD_FINAL_EXECUTION_CHECKLIST.md`
   - Updated `file:///home/ubuntu/acya-app/ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md` → `../../security/ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md` (2 occurrences)
   - Updated `file:///home/ubuntu/acya-app/ACYA_PRODUCTION_SECURITY_REMEDIATION_CHECKLIST.md` → `../../security/ACYA_PRODUCTION_SECURITY_REMEDIATION_CHECKLIST.md`
3. `docs/stock-transfers/ACYA_HISTORICAL_PENDING_TRANSFERS_IMPLEMENTATION_REPORT.md` (line 6):
   - Existing relative link `[ACYA_HISTORICAL_PENDING_TRANSFERS_INVESTIGATION.md](ACYA_HISTORICAL_PENDING_TRANSFERS_INVESTIGATION.md)` remained valid after both files moved together to `docs/stock-transfers/`.
4. `README.md`, `AGENT.md`, and `AGENTS.md`:
   - Verified zero references to the 17 relocated root reports; no modifications required.

---

## 6. Validation Results

| Check | Result | Details |
| :--- | :---: | :--- |
| `git status --short` (pre-commit) | **PASS** | Exactly 17 `R` (rename) entries; zero source, config, backup, or secret files touched |
| `git diff --check` & `--cached --check` | **PASS** | Zero whitespace or conflict-marker issues |
| Root-level Markdown inventory | **PASS** | Exactly 3 files remain: `AGENT.md`, `AGENTS.md`, `README.md` |
| Empty directory check (`find docs -type d -empty`) | **PASS** | 0 empty directories |
| Internal Markdown link validation | **PASS** | 46 links checked across 19 files (`README.md`, `AGENT.md`, and all 17 relocated reports) — **0 broken links** |
| Diff summary | **PASS** | `17 files changed, 4 insertions(+), 4 deletions(-)` (15 pure 100% renames + 2 renames with link updates) |

---

## 7. Git Commit, Push Confirmation & Final Status

- **Commit Hash:** `cfbc7e9bd17261d1cefce5df5b727256272957b0` (`cfbc7e9b`)
- **Commit Message:** `docs(repo): reorganize documentation and clean repository root`
- **Push Result:** `15564828..cfbc7e9b  main -> main` (normal fast-forward push to `origin/main`; no force-push, no history rewrite)
- **Post-Push Status:** `## main...origin/main` (clean working tree prior to committing this report)
