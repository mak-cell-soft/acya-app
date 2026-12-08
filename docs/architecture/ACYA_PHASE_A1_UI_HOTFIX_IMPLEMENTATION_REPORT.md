# ACYA / Élancé — Phase A.1 UI Hotfix Implementation Report

- **Date (UTC):** `2026-12-08`
- **Development Branch:** `feat/phase-a1-ui-hotfix` (branched from approved production baseline `main @ 1bccdad3a9e94ef09269afa1063b8cd9194d3692`)
- **Production Status:** **NOT DEPLOYED** (Development branch only; `main` untouched at `1bccdad3a9e94ef09269afa1063b8cd9194d3692`; zero production container restarts or DB writes)
- **Governing Investigation:** [ACYA_POST_PHASE_A_STOCK_AND_GROUPED_INVOICING_INVESTIGATION.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_POST_PHASE_A_STOCK_AND_GROUPED_INVOICING_INVESTIGATION.md) (Findings `A-01`, `A-02`, `B-01`)
- **Status:** **`COMPLETED & VALIDATED — READY FOR STAKEHOLDER REVIEW / TARGETED UI DEPLOYMENT`**

---

## 1. Files Changed

| File | Scope | Summary of Change |
| :--- | :---: | :--- |
| [elance-app.ui/src/app/settings/page.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/app/settings/page.tsx) | `A-01`, `A-02` | Kept `Stock` as a first-level Admin/SuperAdmin tab (`ADMIN_ONLY_SETTINGS_TABS` and `/settings?tab=stock` preserved). Replaced `flex-wrap` + wide `px-8 py-3.5` triggers with a single-row `flex-nowrap` `TabsList` inside an `overflow-x-auto` wrapper, compact `flex-none shrink-0 px-3.5 xl:px-4 py-2.5` triggers, and Base UI's `data-active:` active-state styling. |
| [elance-app.ui/src/components/settings/stock-tab.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/stock-tab.tsx) | `B-01` | Added explicit French label maps (`WOOD_FILTER_LABELS`, `INVOICIBLE_FILTER_LABELS`, `NEGATIVE_STOCK_FILTER_LABELS`, `selectedCategoryLabel`) passed inside `<SelectValue>{...}</SelectValue>` across all 4 filter dropdowns so Base UI never renders raw technical values (`all`, `true`, `false`, or numeric category IDs), while keeping internal filter values and API query parameters 100% unchanged. |
| [elance-app.ui/src/app/settings/__tests__/settings-page.test.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/app/settings/__tests__/settings-page.test.tsx) | Tests | Added Vitest assertions for single-row 8-tab Admin layout (`flex-nowrap`, `flex-none`, `shrink-0`, `overflow-x-auto`), Base UI `data-active` styling (zero Radix `data-[state=active]`), and 6-tab non-Admin visibility. |
| [elance-app.ui/src/components/settings/__tests__/stock-tab.test.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/__tests__/stock-tab.test.tsx) | Tests | Added Vitest assertions verifying all 4 default French trigger labels (`Toutes catégories`, `Tous types`, `Facturation : Tous`, `Stock négatif : Tous`), all selected French labels (`Articles bois`, `Hors bois`, `Facturable`, `Non facturable`, `Autorisé`, `Bloqué`, category name), absence of raw `all`/`true`/`false`/IDs, reset behavior, and unchanged API query parameters. |

- **`package-lock.json`:** **Untouched** (`0` diff lines).
- **Database / Backend:** **Zero changes** (pure frontend hotfix).

---

## 2. Architecture & UI Design Decisions

### A-01 / A-02 — Settings Navigation Architecture
- **First-Level Tab Retained:** Kept `Stock` as a first-level Admin/SuperAdmin-only tab alongside `Plafond Journalier` (`ADMIN_ONLY_SETTINGS_TABS = ['ceiling', 'stock']`) rather than nesting it under `Paramètres` (which is accessible to non-Admin users with `configuration` permission). Preserves RBAC clarity and the canonical `/settings?tab=stock` URL.
- **Single-Row Layout & Base UI Alignment:**

#### Navigation layout & active-state styling (`settings/page.tsx`)
| Before | After |
| :--- | :--- |
| `<TabsList className="... inline-flex flex-wrap max-w-full ...">` | Wrapped in `<div className="w-full overflow-x-auto pb-1">` with `<TabsList className="... inline-flex flex-nowrap items-center gap-1 h-auto min-w-max">` |
| 8 triggers with `px-8 py-3.5 gap-3` + inherited `flex-1` (~1,370px total, wrapping `Stock` alone onto row 2) | Shared `SETTINGS_TAB_TRIGGER_CLASS` with `flex-none shrink-0 px-3.5 xl:px-4 py-2.5 min-h-[40px] gap-2 text-xs xl:text-sm` (~1,060px total — fits cleanly on 1 desktop row, smoothly scrolls on narrow screens) |
| Radix `data-[state=active]:bg-corp-blue-600 data-[state=active]:text-white` (inert on `@base-ui/react/tabs`) | Base UI `data-active:bg-corp-blue-600 data-active:text-white data-active:shadow-md` |
| `rounded-xl` outer `TabsList` + `rounded-[18px]` inner triggers (inverted radii) | Concentric `rounded-2xl` (`p-1.5`) outer `TabsList` + `rounded-xl` inner triggers |
| `transition-all duration-300` | Specific properties `active:scale-[0.96] transition-[background-color,color,box-shadow,transform] duration-200` |

### B-01 — Base UI `<SelectValue>` French Labels (`stock-tab.tsx`)
- `@base-ui/react/select` (`v1.4.1`) renders raw `value` strings directly inside `<SelectValue />` when neither `children` nor `<Select items={...}>` is provided.
- Passing explicit French display labels inside `<SelectValue>{...}</SelectValue>` preserves internal state (`'all' | 'true' | 'false' | String(cat.id)`) and `GET /api/Merchandise/settings` query parameters (`categoryId`, `isWood`, `isInvoicible`, `allowNegativStock`) without any breaking API or state changes.

---

## 3. Validation & Test Results

| Verification Check | Command / Environment | Result |
| :--- | :--- | :--- |
| **TypeScript Typecheck** | `npx tsc --noEmit` | **PASS (`EXIT_CODE=0`)** |
| **ESLint Tier 1 (New / Owned Files)** | `npx eslint src/components/settings/stock-tab.tsx src/app/settings/__tests__/settings-page.test.tsx src/components/settings/__tests__/stock-tab.test.tsx` | **PASS (`0` errors, `0` warnings)** |
| **ESLint Tier 2 (Pre-Existing File)** | `npx eslint src/app/settings/page.tsx` | **PASS (`0` new errors/warnings in diff**; 1 pre-existing untouched warning/error at `L92:24` `react/no-unescaped-entities`) |
| **Vitest Full Suite** | `node:20-alpine` (`npx vitest run`) | **PASS — `2 / 2` test files, `17 / 17` tests passed (`0` failed, `0` skipped)** (`settings-page.test.tsx`: `7/7`, `stock-tab.test.tsx`: `10/10`) |
| **Production Frontend Docker Builder** | `docker build --target builder` (`Next.js 16.4.6` Turbopack) | **PASS (`EXIT_CODE=0`, compiled in `16.9s`, TypeScript `43s`, `54/54` static pages generated)** |
| **`package-lock.json` Integrity** | `git diff --name-only` | **PASS (untouched)** |

---

## 4. Security, Database & Financial Safeguards

- **RBAC Preserved:** `ADMIN_ONLY_SETTINGS_TABS = ['ceiling', 'stock']` remains strictly enforced; non-Admin users see only 6 tabs and cannot access `/settings?tab=stock` or `/settings?tab=ceiling`.
- **XSS / Output Encoding:** All labels render through React JSX auto-escaping; zero `dangerouslySetInnerHTML` or raw DOM manipulation.
- **Database Migration / Financial Impact:** None (`0` DB changes, `0` backend changes, `0` historical data touched).

---

## 5. Risks, Dependencies & Next Execution Gate

- **Risk Level:** **LOW** (isolated frontend UI hotfix, zero DB or API contract changes, independently mergeable from `feat/phase-a1-ui-hotfix`).
- **Dependencies:** None — can be reviewed, fast-forward merged to `main`, and deployed via targeted `elance-app-ui` rebuild independently of Phase C.
- **Recommended Next Execution Gate:** Stakeholder approval of `feat/phase-a1-ui-hotfix` → merge to `main` → targeted `elance-app-ui` rebuild (`docker compose build --no-cache elance-app-ui && docker compose up -d --no-deps elance-app-ui`), while proceeding to review Phase C readiness in [ACYA_PHASE_C_IMPLEMENTATION_READINESS_REPORT.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_PHASE_C_IMPLEMENTATION_READINESS_REPORT.md).
