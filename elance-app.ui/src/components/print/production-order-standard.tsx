import React from 'react';
import {
  ProductionOrder,
  ProductionStatus,
  ProductionStepStatus,
} from '@/types/production';
import { Enterprise } from '@/types/settings';
import { formatNumber, formatQuantity } from './print-utils';

export interface ProductionOrderStandardProps {
  order: ProductionOrder;
  enterprise?: Enterprise | null;
  generatedAt?: Date | string;
}

const ORDER_STATUS_META: Record<
  ProductionStatus,
  { label: string; badgeClass: string }
> = {
  Planned: { label: 'Planifié', badgeClass: 'po-badge-planned' },
  InProgress: { label: 'En cours', badgeClass: 'po-badge-inprogress' },
  Completed: { label: 'Terminé', badgeClass: 'po-badge-completed' },
  Validated: { label: 'Validé (Stock à jour)', badgeClass: 'po-badge-validated' },
  Cancelled: { label: 'Annulé', badgeClass: 'po-badge-cancelled' },
};

const STEP_STATUS_META: Record<
  ProductionStepStatus,
  { label: string; badgeClass: string }
> = {
  Planned: { label: 'En attente', badgeClass: 'po-step-planned' },
  InProgress: { label: 'En cours', badgeClass: 'po-step-inprogress' },
  Completed: { label: 'Achevé', badgeClass: 'po-step-completed' },
  Cancelled: { label: 'Annulé', badgeClass: 'po-step-cancelled' },
};

function formatDateFr(value?: string | Date | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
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

function formatHours(hours?: number | null): string {
  if (hours === undefined || hours === null) return '0,00 h';
  return `${hours.toFixed(2).replace('.', ',')} h`;
}

/**
 * ProductionOrderStandard
 *
 * Dedicated A4 portrait printable layout for an individual Production Order (Ordre de Fabrication).
 * Renders exclusively persisted order data: enterprise branding, order metadata, progress,
 * manufacturing stages, raw material inputs, labor/work logs, financial summary, notes, and signatures.
 */
export function ProductionOrderStandard({
  order,
  enterprise,
  generatedAt,
}: ProductionOrderStandardProps) {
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

  const statusMeta = ORDER_STATUS_META[order.status] ?? {
    label: order.status,
    badgeClass: 'po-badge-planned',
  };

  const sortedSteps = [...(order.steps ?? [])].sort(
    (a, b) => a.stepNumber - b.stepNumber
  );
  const totalSteps = sortedSteps.length;
  const completedStepsCount = sortedSteps.filter(
    (s) => s.status === 'Completed'
  ).length;
  const inProgressStepsCount = sortedSteps.filter(
    (s) => s.status === 'InProgress'
  ).length;
  const plannedStepsCount = sortedSteps.filter(
    (s) => s.status === 'Planned'
  ).length;
  const cancelledStepsCount = sortedSteps.filter(
    (s) => s.status === 'Cancelled'
  ).length;
  const progressPct =
    totalSteps > 0 ? Math.round((completedStepsCount / totalSteps) * 100) : 0;

  const allMaterials = sortedSteps.flatMap((step) =>
    (step.inputs ?? []).map((input) => ({
      stepNumber: step.stepNumber,
      stepName: step.name,
      input,
    }))
  );

  const allWorkers = sortedSteps.flatMap((step) =>
    (step.workers ?? []).map((worker) => ({
      stepNumber: step.stepNumber,
      stepName: step.name,
      worker,
    }))
  );

  const allWorkLogs = sortedSteps.flatMap((step) =>
    (step.workLogs ?? []).map((log) => ({
      stepNumber: step.stepNumber,
      stepName: step.name,
      log,
    }))
  );

  const manualLaborSum = sortedSteps.reduce(
    (sum, s) => sum + (s.laborCost ?? 0),
    0
  );
  const employeeLaborSum = sortedSteps.reduce(
    (sum, s) => sum + (s.employeeLaborCost ?? 0),
    0
  );

  const hasFinancialData =
    order.totalMaterialCost !== undefined ||
    order.totalLaborCost !== undefined ||
    order.totalOtherCost !== undefined ||
    order.totalProductionCost !== undefined ||
    order.unitProductionCost !== undefined;

  const currency = enterprise?.devise || enterprise?.currency || 'TND';
  const siteDisplay = order.salesSiteName || `Dépôt #${order.salesSiteId}`;
  const printedTimestamp = formatDateTimeFr(generatedAt ?? new Date());

  return (
    <div className="print-container production-order-print-page">
      {/* 1. Header: Enterprise Branding + Document Identity */}
      <header className="po-header">
        <div className="po-company-block">
          <div className="po-brand-row">
            {isSafeLogoUrl(enterprise?.logoUrl) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={enterprise.logoUrl}
                alt={companyName}
                className="po-company-logo"
              />
            ) : (
              <div className="po-logo-emblem" aria-hidden="true">
                {companyName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="po-company-name">{companyName}</h1>
              {companySub && <p className="po-company-meta">{companySub}</p>}
            </div>
          </div>
          {companyAddress && <p className="po-company-meta">{companyAddress}</p>}
          {companyPhone && (
            <p className="po-company-meta">Tél : {companyPhone}</p>
          )}
          {companyEmail && <p className="po-company-meta">{companyEmail}</p>}
          {companyFiscal && (
            <p className="po-company-meta po-mono">{companyFiscal}</p>
          )}
        </div>

        <div className="po-doc-identity">
          <div className="po-doc-kicker">Atelier &amp; Production</div>
          <h2 className="po-doc-title">ORDRE DE FABRICATION</h2>
          <div className="po-doc-ref po-mono">{order.reference}</div>
          <div className="po-doc-status-wrap">
            <span className={`po-status-badge ${statusMeta.badgeClass}`}>
              {statusMeta.label}
            </span>
          </div>
          <div className="po-doc-date">
            Imprimé le : <span className="po-mono">{printedTimestamp}</span>
          </div>
        </div>
      </header>

      {/* 2. Order Information Card */}
      <section className="po-section po-order-info-card">
        <div className="po-section-title">Informations de l&apos;Ordre</div>
        <div className="po-info-grid">
          <div className="po-info-item po-info-span-2">
            <span className="po-info-label">
              Description / Commande client / Projet
            </span>
            <span className="po-info-value po-bold">
              {order.description || '—'}
            </span>
          </div>

          <div className="po-info-item">
            <span className="po-info-label">Lieu de production / Dépôt</span>
            <span className="po-info-value po-bold">{siteDisplay}</span>
          </div>

          <div className="po-info-item">
            <span className="po-info-label">Statut actuel</span>
            <span className="po-info-value po-bold">{statusMeta.label}</span>
          </div>

          <div className="po-info-item">
            <span className="po-info-label">Début prévu</span>
            <span className="po-info-value po-mono">
              {formatDateFr(order.plannedStartDate)}
            </span>
          </div>

          <div className="po-info-item">
            <span className="po-info-label">Fin prévue</span>
            <span className="po-info-value po-mono">
              {formatDateFr(order.plannedEndDate)}
            </span>
          </div>

          {(order.actualStartDate || order.actualEndDate) && (
            <>
              <div className="po-info-item">
                <span className="po-info-label">Début effectif</span>
                <span className="po-info-value po-mono">
                  {formatDateFr(order.actualStartDate)}
                </span>
              </div>
              <div className="po-info-item">
                <span className="po-info-label">Fin effective</span>
                <span className="po-info-value po-mono">
                  {formatDateFr(order.actualEndDate)}
                </span>
              </div>
            </>
          )}

          <div className="po-info-item">
            <span className="po-info-label">Quantité objectif</span>
            <span className="po-info-value po-mono po-bold">
              {formatQuantity(order.plannedOutputQuantity, 'U')} unités
            </span>
          </div>

          <div className="po-info-item">
            <span className="po-info-label">Quantité produite</span>
            <span className="po-info-value po-mono po-bold">
              {order.actualOutputQuantity !== undefined &&
              order.actualOutputQuantity !== null
                ? `${formatQuantity(order.actualOutputQuantity, 'U')} unités`
                : '—'}
            </span>
          </div>

          <div className="po-info-item">
            <span className="po-info-label">Créé par</span>
            <span className="po-info-value">{order.createdByName || '—'}</span>
          </div>

          <div className="po-info-item">
            <span className="po-info-label">Date de création</span>
            <span className="po-info-value po-mono">
              {formatDateFr(order.creationDate)}
            </span>
          </div>
        </div>
      </section>

      {/* 3. Manufacturing Progress */}
      <section className="po-section po-progress-card">
        <div className="po-progress-header">
          <div>
            <div className="po-section-title" style={{ marginBottom: 0 }}>
              Avancement Global de Fabrication
            </div>
            <div className="po-progress-subtitle">
              {completedStepsCount} sur {totalSteps} étape
              {totalSteps > 1 ? 's' : ''} achevée
              {completedStepsCount > 1 ? 's' : ''}
              {inProgressStepsCount > 0
                ? ` • ${inProgressStepsCount} en cours`
                : ''}
              {plannedStepsCount > 0 ? ` • ${plannedStepsCount} en attente` : ''}
              {cancelledStepsCount > 0
                ? ` • ${cancelledStepsCount} annulée${cancelledStepsCount > 1 ? 's' : ''}`
                : ''}
            </div>
          </div>
          <div className="po-progress-pct po-mono">{progressPct}%</div>
        </div>
        <div className="po-progress-track">
          <div
            className="po-progress-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </section>

      {/* 4. Manufacturing Stages Table */}
      <section className="po-section">
        <div className="po-section-title">
          Étapes de Fabrication ({totalSteps})
        </div>
        {sortedSteps.length === 0 ? (
          <div className="po-empty-box">
            Aucune étape de fabrication définie pour cet ordre.
          </div>
        ) : (
          <table className="po-table">
            <thead>
              <tr>
                <th style={{ width: '6%' }}>N°</th>
                <th style={{ width: '28%' }}>Étape &amp; Description</th>
                <th style={{ width: '13%' }}>Statut</th>
                <th style={{ width: '15%' }}>Dates</th>
                <th style={{ width: '20%' }}>Produit de sortie / Qté</th>
                <th className="po-text-right" style={{ width: '18%' }}>
                  Coût étape ({currency})
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedSteps.map((step) => {
                const stepMeta = STEP_STATUS_META[step.status] ?? {
                  label: step.status,
                  badgeClass: 'po-step-planned',
                };
                const outputLabel =
                  step.outputMerchandiseDesignation ||
                  step.outputMerchandiseRef ||
                  '—';
                const stepLaborTotal =
                  (step.laborCost ?? 0) + (step.employeeLaborCost ?? 0);

                return (
                  <tr key={step.id} className="po-avoid-break">
                    <td className="po-mono po-bold po-text-center">
                      {step.stepNumber}
                    </td>
                    <td>
                      <div className="po-bold">{step.name}</div>
                      {step.description && (
                        <div className="po-muted-small">{step.description}</div>
                      )}
                    </td>
                    <td>
                      <span
                        className={`po-step-badge ${stepMeta.badgeClass}`}
                      >
                        {stepMeta.label}
                      </span>
                    </td>
                    <td className="po-mono po-small">
                      <div>Déb : {formatDateFr(step.startDate)}</div>
                      <div>Fin : {formatDateFr(step.endDate)}</div>
                    </td>
                    <td>
                      <div className="po-small po-bold">{outputLabel}</div>
                      {step.outputMerchandiseRef &&
                        step.outputMerchandiseDesignation && (
                          <div className="po-mono po-muted-small">
                            {step.outputMerchandiseRef}
                          </div>
                        )}
                      <div className="po-mono po-muted-small">
                        Prév : {formatQuantity(step.plannedOutputQuantity, 'U')}
                        {step.actualOutputQuantity !== undefined &&
                        step.actualOutputQuantity !== null
                          ? ` | Réel : ${formatQuantity(step.actualOutputQuantity, 'U')}`
                          : ''}
                      </div>
                    </td>
                    <td className="po-text-right po-mono">
                      <div className="po-bold">
                        {step.totalStepCost !== undefined &&
                        step.totalStepCost !== null
                          ? formatNumber(step.totalStepCost)
                          : '—'}
                      </div>
                      <div className="po-muted-small">
                        Mat : {formatNumber(step.materialCost ?? 0)}
                      </div>
                      {stepLaborTotal > 0 && (
                        <div className="po-muted-small">
                          MO : {formatNumber(stepLaborTotal)}
                        </div>
                      )}
                      {(step.otherCost ?? 0) > 0 && (
                        <div className="po-muted-small">
                          Aut. : {formatNumber(step.otherCost ?? 0)}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* 5. Raw Materials & Associated Quantities */}
      <section className="po-section">
        <div className="po-section-title">
          Matières Premières &amp; Consommations ({allMaterials.length})
        </div>
        {allMaterials.length === 0 ? (
          <div className="po-empty-box">
            Aucune matière première renseignée pour cet ordre.
          </div>
        ) : (
          <table className="po-table">
            <thead>
              <tr>
                <th style={{ width: '7%' }}>Étape</th>
                <th style={{ width: '15%' }}>Référence</th>
                <th style={{ width: '32%' }}>Désignation matière</th>
                <th className="po-text-center" style={{ width: '8%' }}>
                  Unité
                </th>
                <th className="po-text-right" style={{ width: '10%' }}>
                  Qté prévue
                </th>
                <th className="po-text-right" style={{ width: '10%' }}>
                  Qté réelle
                </th>
                <th className="po-text-right" style={{ width: '9%' }}>
                  P.U.
                </th>
                <th className="po-text-right" style={{ width: '9%' }}>
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {allMaterials.map(({ stepNumber, input }, idx) => (
                <tr key={input.id || `${stepNumber}-${idx}`} className="po-avoid-break">
                  <td className="po-mono po-text-center">#{stepNumber}</td>
                  <td className="po-mono po-bold">
                    {input.merchandiseRef || `M-${input.merchandiseId}`}
                  </td>
                  <td>{input.merchandiseDesignation || '—'}</td>
                  <td className="po-text-center po-bold">
                    {input.unit || 'U'}
                  </td>
                  <td className="po-text-right po-mono">
                    {formatQuantity(input.plannedQuantity, input.unit)}
                  </td>
                  <td className="po-text-right po-mono po-bold">
                    {input.actualQuantity !== undefined &&
                    input.actualQuantity !== null
                      ? formatQuantity(input.actualQuantity, input.unit)
                      : '—'}
                  </td>
                  <td className="po-text-right po-mono">
                    {input.unitCost !== undefined && input.unitCost !== null
                      ? formatNumber(input.unitCost)
                      : '—'}
                  </td>
                  <td className="po-text-right po-mono po-bold">
                    {input.totalCost !== undefined && input.totalCost !== null
                      ? formatNumber(input.totalCost)
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* 6. Labor & Personnel Tracking (only when workers or work logs are persisted) */}
      {(allWorkers.length > 0 || allWorkLogs.length > 0) && (
        <section className="po-section">
          <div className="po-section-title">
            Main d&apos;Œuvre &amp; Pointages Atelier
          </div>

          {allWorkers.length > 0 && (
            <table className="po-table" style={{ marginBottom: allWorkLogs.length > 0 ? '3mm' : 0 }}>
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Étape</th>
                  <th style={{ width: '32%' }}>Ouvrier / Collaborateur affecté</th>
                  <th className="po-text-right" style={{ width: '15%' }}>
                    Heures prévues
                  </th>
                  <th className="po-text-right" style={{ width: '20%' }}>
                    Taux horaire ({currency})
                  </th>
                  <th className="po-text-right" style={{ width: '25%' }}>
                    Montant estimé ({currency})
                  </th>
                </tr>
              </thead>
              <tbody>
                {allWorkers.map(({ stepNumber, worker }) => (
                  <tr key={worker.id} className="po-avoid-break">
                    <td className="po-mono po-text-center">#{stepNumber}</td>
                    <td className="po-bold">{worker.employeeFullName}</td>
                    <td className="po-text-right po-mono">
                      {formatHours(worker.plannedHours)}
                    </td>
                    <td className="po-text-right po-mono">
                      {formatNumber(worker.defaultHourlyRate)}
                    </td>
                    <td className="po-text-right po-mono po-bold">
                      {formatNumber(worker.estimatedLaborAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {allWorkLogs.length > 0 && (
            <table className="po-table">
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Étape</th>
                  <th style={{ width: '14%' }}>Date</th>
                  <th style={{ width: '30%' }}>Ouvrier (Pointage effectif)</th>
                  <th className="po-text-right" style={{ width: '14%' }}>
                    Heures réelles
                  </th>
                  <th className="po-text-right" style={{ width: '16%' }}>
                    Taux ({currency})
                  </th>
                  <th className="po-text-right" style={{ width: '18%' }}>
                    Montant ({currency})
                  </th>
                </tr>
              </thead>
              <tbody>
                {allWorkLogs.map(({ stepNumber, log }) => (
                  <tr key={log.id} className="po-avoid-break">
                    <td className="po-mono po-text-center">#{stepNumber}</td>
                    <td className="po-mono">{formatDateFr(log.workDate)}</td>
                    <td className="po-bold">{log.employeeFullName}</td>
                    <td className="po-text-right po-mono">
                      {formatHours(log.actualHours)}
                    </td>
                    <td className="po-text-right po-mono">
                      {formatNumber(log.hourlyRate)}
                    </td>
                    <td className="po-text-right po-mono po-bold">
                      {formatNumber(log.calculatedLaborAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* 7. Financial & Cost Summary */}
      {hasFinancialData && (
        <section className="po-section po-cost-summary po-avoid-break">
          <div className="po-section-title">
            Synthèse Financière &amp; Coûts de Fabrication
          </div>
          <div className="po-cost-grid">
            <div className="po-cost-card">
              <div className="po-cost-label">Matières Premières</div>
              <div className="po-cost-value po-mono">
                {formatNumber(order.totalMaterialCost ?? 0)} {currency}
              </div>
            </div>
            <div className="po-cost-card">
              <div className="po-cost-label">Main d&apos;Œuvre Totale</div>
              <div className="po-cost-value po-mono">
                {formatNumber(order.totalLaborCost ?? 0)} {currency}
              </div>
              {(manualLaborSum > 0 || employeeLaborSum > 0) && (
                <div className="po-cost-sub po-mono">
                  Forfait : {formatNumber(manualLaborSum)} | Ouvriers :{' '}
                  {formatNumber(employeeLaborSum)}
                </div>
              )}
            </div>
            <div className="po-cost-card">
              <div className="po-cost-label">Autres Frais</div>
              <div className="po-cost-value po-mono">
                {formatNumber(order.totalOtherCost ?? 0)} {currency}
              </div>
            </div>
            <div className="po-cost-card po-cost-highlight">
              <div className="po-cost-label">Coût Total de Production</div>
              <div className="po-cost-value po-mono">
                {formatNumber(order.totalProductionCost ?? 0)} {currency}
              </div>
              {order.unitProductionCost !== undefined &&
                order.unitProductionCost !== null && (
                  <div className="po-cost-sub po-mono">
                    Coût unitaire : {formatNumber(order.unitProductionCost)}{' '}
                    {currency} / U
                  </div>
                )}
            </div>
          </div>
        </section>
      )}

      {/* 8. Remarks / Instructions */}
      <section className="po-section po-notes-box po-avoid-break">
        <div className="po-section-title">Remarques &amp; Instructions</div>
        <p className="po-notes-content">
          {order.notes?.trim()
            ? order.notes
            : 'Aucune remarque ou instruction particulière renseignée.'}
        </p>
      </section>

      {/* 9. Signatures */}
      <section className="po-signatures po-avoid-break">
        <div className="po-sig-box">
          <div className="po-sig-title">Chef d&apos;Atelier / Production</div>
          <div className="po-sig-space" />
          <div className="po-sig-caption">Date, Nom &amp; Signature</div>
        </div>
        <div className="po-sig-box">
          <div className="po-sig-title">Magasinier / Contrôle Qualité</div>
          <div className="po-sig-space" />
          <div className="po-sig-caption">Date, Visa &amp; Observations</div>
        </div>
        <div className="po-sig-box">
          <div className="po-sig-title">Direction / Validation</div>
          <div className="po-sig-space" />
          <div className="po-sig-caption">Cachet &amp; Signature</div>
        </div>
      </section>

      {/* 10. Document Footer */}
      <footer className="po-footer">
        <span>
          {companyName} — Ordre de Fabrication {order.reference}
        </span>
        <span className="po-mono">Généré le {printedTimestamp}</span>
      </footer>
    </div>
  );
}
