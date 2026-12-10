# ACYA — Documentation Cleanup Report

- **Date (UTC):** `2026-12-10`
- **Branch:** `feat/supplier-invoice-update-uat`
- **Commit SHA:** `401b0ed1f64f42df9e9312218be3a633208a3278` (`401b0ed1`)
- **Commit Message:** `docs: organize ACYA technical and deployment reports`
- **Remote Push Status:** Fast-forward pushed to `origin/feat/supplier-invoice-update-uat` (`9d55c0e7..401b0ed1`)
- **Scope:** Documentation-only cleanup of repository root (no application source, database, Docker, deployment, or environment changes)

---

## 1. Files Moved (Old Path → New Path)

All 12 ACYA Markdown reports were relocated from the repository root into structured directories under `docs/`. No destination conflicts or duplicate files existed. SHA-256 checksums were verified before and after moving.

### Security (`docs/security/`)

| Old Path | New Path | Git Tracking |
| :--- | :--- | :--- |
| `ACYA_PRODUCTION_VPS_PHASE_0_5B_SECURITY_PREFLIGHT_REPORT.md` | `docs/security/ACYA_PRODUCTION_VPS_PHASE_0_5B_SECURITY_PREFLIGHT_REPORT.md` | Renamed (`R100` via `git mv`) |

### Deployment — Staging (`docs/deployment/staging/`)

| Old Path | New Path | Git Tracking |
| :--- | :--- | :--- |
| `ACYA_STAGING_DATABASE_RESTORATION_REPORT.md` | `docs/deployment/staging/ACYA_STAGING_DATABASE_RESTORATION_REPORT.md` | Added |
| `ACYA_STAGING_DEPLOYMENT_REPORT.md` | `docs/deployment/staging/ACYA_STAGING_DEPLOYMENT_REPORT.md` | Added |
| `ACYA_STAGING_GIT_CONSOLIDATION_REPORT.md` | `docs/deployment/staging/ACYA_STAGING_GIT_CONSOLIDATION_REPORT.md` | Added |
| `ACYA_STAGING_INFRASTRUCTURE_ASSESSMENT.md` | `docs/deployment/staging/ACYA_STAGING_INFRASTRUCTURE_ASSESSMENT.md` | Added |
| `ACYA_STAGING_VPS_PROVISIONING_REPORT.md` | `docs/deployment/staging/ACYA_STAGING_VPS_PROVISIONING_REPORT.md` | Added |

### Features — Supplier Invoice Update (`docs/features/supplier-invoice-update/`)

| Old Path | New Path | Git Tracking |
| :--- | :--- | :--- |
| `ACYA_SUPPLIER_INVOICE_UPDATE_INVESTIGATION.md` | `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_INVESTIGATION.md` | Added |
| `ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_1_REPORT.md` | `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_1_REPORT.md` | Added |
| `ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_2_REPORT.md` | `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_2_REPORT.md` | Added |
| `ACYA_SUPPLIER_INVOICE_UPDATE_CONCURRENCY_HARDENING_REPORT.md` | `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_CONCURRENCY_HARDENING_REPORT.md` | Added |
| `ACYA_SUPPLIER_INVOICE_UPDATE_STAGING_UAT_REPORT.md` | `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_STAGING_UAT_REPORT.md` | Added |
| `ACYA_SUPPLIER_INVOICE_UPDATE_PRODUCTION_DEPLOYMENT_REPORT.md` | `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_PRODUCTION_DEPLOYMENT_REPORT.md` | Added |

---

## 2. Preserved Root Documentation

The following Markdown files remain untouched at the repository root:

- `README.md`
- `AGENT.md`
- `AGENTS.md`

---

## 3. Markdown Reference Updates

Only broken `file:///home/ubuntu/acya-app/...` link targets pointing to the old root paths were updated to clean relative paths. No historical report prose, findings, or conclusions were altered.

| File Updated | Lines | Old Link Target(s) | New Relative Target(s) |
| :--- | :---: | :--- | :--- |
| `docs/deployment/staging/ACYA_STAGING_DEPLOYMENT_REPORT.md` | L15–L19 | `file:///home/ubuntu/acya-app/ACYA_SUPPLIER_INVOICE_UPDATE_CONCURRENCY_HARDENING_REPORT.md`<br>`file:///home/ubuntu/acya-app/ACYA_STAGING_GIT_CONSOLIDATION_REPORT.md`<br>`file:///home/ubuntu/acya-app/ACYA_STAGING_VPS_PROVISIONING_REPORT.md` (x2)<br>`file:///home/ubuntu/acya-app/ACYA_STAGING_DATABASE_RESTORATION_REPORT.md` | `../../features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_CONCURRENCY_HARDENING_REPORT.md`<br>`./ACYA_STAGING_GIT_CONSOLIDATION_REPORT.md`<br>`./ACYA_STAGING_VPS_PROVISIONING_REPORT.md` (x2)<br>`./ACYA_STAGING_DATABASE_RESTORATION_REPORT.md` |
| `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_STAGING_UAT_REPORT.md` | L52 | `file:///home/ubuntu/acya-app/ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_2_REPORT.md#L79-L100` | `./ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_2_REPORT.md#L79-L100` |
| `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_1_REPORT.md` | L6 | `file:///home/ubuntu/acya-app/ACYA_SUPPLIER_INVOICE_UPDATE_INVESTIGATION.md` | `./ACYA_SUPPLIER_INVOICE_UPDATE_INVESTIGATION.md` |
| `docs/features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_2_REPORT.md` | L7–L8 | `file:///home/ubuntu/acya-app/ACYA_SUPPLIER_INVOICE_UPDATE_INVESTIGATION.md`<br>`file:///home/ubuntu/acya-app/ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_1_REPORT.md` | `./ACYA_SUPPLIER_INVOICE_UPDATE_INVESTIGATION.md`<br>`./ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_1_REPORT.md` |

---

## 4. Git Consolidation Summary

- **Branch:** `feat/supplier-invoice-update-uat`
- **Previous HEAD:** `9d55c0e726c78c07692974fd46ab7979c8bc4537`
- **New HEAD Commit SHA:** `401b0ed1f64f42df9e9312218be3a633208a3278`
- **Commit Message:** `docs: organize ACYA technical and deployment reports`
- **Diff Summary:** `12 files changed, 1498 insertions(+)` (1 rename at 100% similarity, 11 added reports)
- **Push Result:** Safe fast-forward push `9d55c0e7..401b0ed1` to `origin/feat/supplier-invoice-update-uat`

---

## 5. Unrelated Files Deliberately Excluded

The following 12 pre-existing untracked Markdown reports already located inside `docs/architecture/` and `docs/infrastructure/` were unrelated to the repository root cleanup and were deliberately preserved untouched and unstaged:

- `docs/architecture/ACYA_GATE_4B_PHASE_A_PRODUCTION_DEPLOYMENT_REPORT.md`
- `docs/architecture/ACYA_GATE_6_1_DOCUMENTATION_PREPARATION_REPORT.md`
- `docs/architecture/ACYA_GATE_6_2_BUSINESS_SIGNOFF_FORMALIZATION_REPORT.md`
- `docs/architecture/ACYA_GATE_6_PRE_DEPLOYMENT_ACCEPTANCE_REPORT.md`
- `docs/architecture/ACYA_PHASE_A1_PRODUCTION_DEPLOYMENT_REPORT.md`
- `docs/architecture/ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md`
- `docs/architecture/ACYA_PHASE_C_RELEASE_READINESS_CHECKLIST.md`
- `docs/architecture/ACYA_POST_PHASE_A_STOCK_AND_GROUPED_INVOICING_INVESTIGATION.md`
- `docs/infrastructure/ACYA_GATE_7_OPERATIONAL_READINESS_REPORT.md`
- `docs/infrastructure/ACYA_GROUPED_INVOICE_UI_POLISH_DEPLOYMENT_REPORT.md`
- `docs/infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_REPORT.md`
- `docs/infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md`

---

## 6. Final Validation & Git Status

### Validation Checklist

- [x] Repository root contains only `README.md`, `AGENT.md`, and `AGENTS.md` as Markdown files.
- [x] All 12 reports verified in their target directories under `docs/security/`, `docs/deployment/staging/`, and `docs/features/supplier-invoice-update/`.
- [x] Zero reports lost, overwritten, or deleted.
- [x] Zero broken `file:///home/ubuntu/acya-app/ACYA_*` references remaining.
- [x] Zero application source, config, `.env`, database, or Docker modifications.
- [x] Documentation changes cleanly committed (`401b0ed1`) and pushed to `origin/feat/supplier-invoice-update-uat`.

### Final `git status --short` (Post-Commit, Pre-Report Generation)

```text
?? docs/architecture/ACYA_GATE_4B_PHASE_A_PRODUCTION_DEPLOYMENT_REPORT.md
?? docs/architecture/ACYA_GATE_6_1_DOCUMENTATION_PREPARATION_REPORT.md
?? docs/architecture/ACYA_GATE_6_2_BUSINESS_SIGNOFF_FORMALIZATION_REPORT.md
?? docs/architecture/ACYA_GATE_6_PRE_DEPLOYMENT_ACCEPTANCE_REPORT.md
?? docs/architecture/ACYA_PHASE_A1_PRODUCTION_DEPLOYMENT_REPORT.md
?? docs/architecture/ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md
?? docs/architecture/ACYA_PHASE_C_RELEASE_READINESS_CHECKLIST.md
?? docs/architecture/ACYA_POST_PHASE_A_STOCK_AND_GROUPED_INVOICING_INVESTIGATION.md
?? docs/infrastructure/ACYA_GATE_7_OPERATIONAL_READINESS_REPORT.md
?? docs/infrastructure/ACYA_GROUPED_INVOICE_UI_POLISH_DEPLOYMENT_REPORT.md
?? docs/infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_REPORT.md
?? docs/infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md
```

*(Note: This cleanup report file `docs/DOCUMENTATION_CLEANUP_REPORT.md` was generated in Phase 6 after recording commit `401b0ed1`.)*
