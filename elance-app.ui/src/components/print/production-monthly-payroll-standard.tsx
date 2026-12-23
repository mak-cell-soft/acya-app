import React from 'react';
import { MonthlyEmployeePayableSummary } from '@/types/production';
import { Enterprise } from '@/types/settings';

export interface ProductionMonthlyPayrollStandardProps {
  summary: MonthlyEmployeePayableSummary;
  enterprise?: Enterprise | null;
  generatedAt?: Date | string;
}

const MONTH_NAMES_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export function formatPayrollPeriodLabel(year: number, month: number): string {
  const monthName = MONTH_NAMES_FR[month - 1] || `Mois ${month}`;
  return `${monthName} ${year}`;
}

function formatDateTimeFr(value?: string | Date | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isSafeLogoUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return /^(\/(?!\/)|https?:\/\/)/i.test(trimmed);
}

/**
 * ProductionMonthlyPayrollStandard
 *
 * Dedicated A4 portrait printable document for Personnel & Prestations -> Récapitulatif Mensuel Calculé.
 * Displays the exact backend-calculated monthly remuneration summary without recalculating amounts.
 * Follows Élancé's Light Industrial Theme for clean, ink-friendly office printing.
 */
export function ProductionMonthlyPayrollStandard({
  summary,
  enterprise,
  generatedAt,
}: ProductionMonthlyPayrollStandardProps) {
  const companyName = enterprise?.name || 'ENTREPRISE';
  const companySub =
    enterprise?.description ||
    (enterprise?.capital ? `Capital : ${enterprise.capital}` : '');
  const companyAddress = enterprise?.siegeAddress || '';
  const companyPhone = [enterprise?.phone, enterprise?.mobileOne]
    .filter(Boolean)
    .join(' | ');
  const companyEmail = enterprise?.email || '';
  const companyFiscal = [
    enterprise?.matriculeFiscal ? `M.F : ${enterprise.matriculeFiscal}` : '',
    enterprise?.commercialregister ? `R.C : ${enterprise.commercialregister}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const currency = enterprise?.devise || enterprise?.currency || 'TND';
  const periodLabel = formatPayrollPeriodLabel(summary.year, summary.month);
  const printedTimestamp = formatDateTimeFr(generatedAt ?? new Date());
  const employees = summary.employees ?? [];

  return (
    <div className="print-container production-monthly-payroll-print-page">
      {/* 1. Document Header */}
      <header className="pmp-header">
        <div className="pmp-company-block">
          <div className="pmp-brand-row">
            {isSafeLogoUrl(enterprise?.logoUrl) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={enterprise.logoUrl}
                alt={companyName}
                className="pmp-company-logo"
              />
            ) : (
              <div className="pmp-logo-emblem" aria-hidden="true">
                {companyName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="pmp-company-name">{companyName}</h1>
              {companySub && <p className="pmp-company-meta">{companySub}</p>}
            </div>
          </div>
          {companyAddress && <p className="pmp-company-meta">{companyAddress}</p>}
          {companyPhone && <p className="pmp-company-meta">Tél : {companyPhone}</p>}
          {companyEmail && <p className="pmp-company-meta">{companyEmail}</p>}
          {companyFiscal && (
            <p className="pmp-company-meta pmp-mono">{companyFiscal}</p>
          )}
        </div>

        <div className="pmp-doc-identity">
          <div className="pmp-doc-kicker">
            Atelier &amp; Production — Personnel &amp; Prestations
          </div>
          <h2 className="pmp-doc-title">
            RÉCAPITULATIF MENSUEL DES RÉMUNÉRATIONS
          </h2>
          <div className="pmp-period-wrap">
            <span className="pmp-period-badge">Période : {periodLabel}</span>
          </div>
          <div className="pmp-doc-date">
            Imprimé le : <span className="pmp-mono">{printedTimestamp}</span>
          </div>
        </div>
      </header>

      {/* 2. Monthly KPI Summary */}
      <section className="pmp-section pmp-avoid-break">
        <div className="pmp-section-title">
          Synthèse Mensuelle — {periodLabel}
        </div>
        <div className="pmp-kpi-grid">
          <div className="pmp-kpi-card">
            <div className="pmp-kpi-label">FABRICATION (ORDRES)</div>
            <div className="pmp-kpi-value pmp-mono">
              {Number(summary.totalManufacturingAmount ?? 0).toFixed(3)}{' '}
              <span className="pmp-kpi-unit">{currency}</span>
            </div>
            <div className="pmp-kpi-sub pmp-text-blue pmp-mono">
              {Number(summary.totalManufacturingHours ?? 0).toFixed(1)} heures pointées
            </div>
          </div>

          <div className="pmp-kpi-card pmp-kpi-emerald">
            <div className="pmp-kpi-label">PRESTATIONS HORS ORDRES</div>
            <div className="pmp-kpi-value pmp-mono">
              {Number(summary.totalOtherAmount ?? 0).toFixed(3)}{' '}
              <span className="pmp-kpi-unit">{currency}</span>
            </div>
            <div className="pmp-kpi-sub pmp-text-emerald pmp-mono">
              {Number(summary.totalOtherHours ?? 0).toFixed(1)} heures diverses
            </div>
          </div>

          <div className="pmp-kpi-card">
            <div className="pmp-kpi-label">TOTAL HEURES TRAVAILLÉES</div>
            <div className="pmp-kpi-value pmp-mono">
              {Number(summary.totalPayableHours ?? 0).toFixed(1)}{' '}
              <span className="pmp-kpi-unit">heures</span>
            </div>
            <div className="pmp-kpi-sub">
              {employees.length} ouvrier(s) actif(s)
            </div>
          </div>

          <div className="pmp-kpi-card pmp-kpi-highlight">
            <div className="pmp-kpi-label">MONTANT TOTAL CALCULÉ À PAYER</div>
            <div className="pmp-kpi-value pmp-mono">
              {Number(summary.totalPayableAmount ?? 0).toFixed(3)}{' '}
              <span className="pmp-kpi-unit">{currency}</span>
            </div>
            <div className="pmp-kpi-sub">
              Base calculée (ordres non annulés + divers)
            </div>
          </div>
        </div>
      </section>

      {/* 3. Detailed Breakdown by Worker */}
      <section className="pmp-section">
        <div className="pmp-section-title">
          Détail par Ouvrier — {periodLabel} ({employees.length} collaborateur
          {employees.length > 1 ? 's' : ''})
        </div>

        {employees.length === 0 ? (
          <div className="pmp-empty-box">
            Aucune activité enregistrée pour la période {periodLabel}. Aucune
            session d&apos;ordre de fabrication ni prestation hors ordres n&apos;a
            été pointée.
          </div>
        ) : (
          <table className="pmp-table">
            <thead>
              <tr>
                <th style={{ width: '26%' }}>Ouvrier</th>
                <th className="pmp-text-right" style={{ width: '10%' }}>
                  Heures Fab.
                </th>
                <th className="pmp-text-right" style={{ width: '13%' }}>
                  Montant Fab. ({currency})
                </th>
                <th className="pmp-text-right" style={{ width: '11%' }}>
                  Heures Hors Ordres
                </th>
                <th className="pmp-text-right" style={{ width: '14%' }}>
                  Montant Hors Ordres ({currency})
                </th>
                <th className="pmp-text-right" style={{ width: '10%' }}>
                  Total Heures
                </th>
                <th className="pmp-text-right" style={{ width: '16%' }}>
                  Montant Calculé à Payer ({currency})
                </th>
              </tr>
            </thead>
            <tbody>
              {employees.map((emp) => (
                <tr key={emp.personId} className="pmp-avoid-break">
                  <td className="pmp-bold">{emp.employeeFullName}</td>
                  <td className="pmp-text-right pmp-mono">
                    {Number(emp.manufacturingHours).toFixed(1)} h
                  </td>
                  <td className="pmp-text-right pmp-mono pmp-text-blue pmp-semibold">
                    {Number(emp.manufacturingAmount).toFixed(3)}
                  </td>
                  <td className="pmp-text-right pmp-mono">
                    {Number(emp.otherHours).toFixed(1)} h
                  </td>
                  <td className="pmp-text-right pmp-mono pmp-text-emerald pmp-semibold">
                    {Number(emp.otherAmount).toFixed(3)}
                  </td>
                  <td className="pmp-text-right pmp-mono pmp-bold">
                    {Number(emp.totalPayableHours).toFixed(1)} h
                  </td>
                  <td className="pmp-text-right pmp-mono pmp-bold pmp-payable-cell">
                    {Number(emp.totalPayableAmount).toFixed(3)}
                  </td>
                </tr>
              ))}
              {/* Grand Total Row (uses authoritative backend summary totals) */}
              <tr className="pmp-total-row pmp-avoid-break">
                <td className="pmp-bold pmp-uppercase">Total Général</td>
                <td className="pmp-text-right pmp-mono pmp-bold">
                  {Number(summary.totalManufacturingHours).toFixed(1)} h
                </td>
                <td className="pmp-text-right pmp-mono pmp-bold pmp-text-blue">
                  {Number(summary.totalManufacturingAmount).toFixed(3)}
                </td>
                <td className="pmp-text-right pmp-mono pmp-bold">
                  {Number(summary.totalOtherHours).toFixed(1)} h
                </td>
                <td className="pmp-text-right pmp-mono pmp-bold pmp-text-emerald">
                  {Number(summary.totalOtherAmount).toFixed(3)}
                </td>
                <td className="pmp-text-right pmp-mono pmp-bold">
                  {Number(summary.totalPayableHours).toFixed(1)} h
                </td>
                <td className="pmp-text-right pmp-mono pmp-total-payable">
                  {Number(summary.totalPayableAmount).toFixed(3)}
                </td>
              </tr>
            </tbody>
          </table>
        )}
      </section>

      {/* 4. Calculation Basis Note */}
      <section className="pmp-section pmp-note-box pmp-avoid-break">
        <p className="pmp-note-text">
          <strong>Base de calcul :</strong> Les montants indiqués représentent
          les rémunérations calculées sur les sessions effectives enregistrées
          pour <strong>{periodLabel}</strong> (ordres de fabrication non annulés
          et prestations diverses hors ordres). Document de préparation et de
          suivi interne.
        </p>
      </section>

      {/* 5. Signature Areas */}
      <section className="pmp-signatures pmp-avoid-break">
        <div className="pmp-sig-box">
          <div className="pmp-sig-title">RESPONSABLE PRODUCTION</div>
          <div className="pmp-sig-space" />
          <div className="pmp-sig-caption">Date, Nom &amp; Signature</div>
        </div>
        <div className="pmp-sig-box">
          <div className="pmp-sig-title">RESPONSABLE RH / ADMINISTRATION</div>
          <div className="pmp-sig-space" />
          <div className="pmp-sig-caption">Date, Nom &amp; Signature</div>
        </div>
        <div className="pmp-sig-box">
          <div className="pmp-sig-title">DIRECTION</div>
          <div className="pmp-sig-space" />
          <div className="pmp-sig-caption">Date, Nom &amp; Signature</div>
        </div>
      </section>

      {/* 6. Document Footer */}
      <footer className="pmp-footer">
        <span>
          {companyName} — Récapitulatif Mensuel des Rémunérations ({periodLabel})
        </span>
        <span className="pmp-mono">Généré le {printedTimestamp}</span>
      </footer>
    </div>
  );
}
