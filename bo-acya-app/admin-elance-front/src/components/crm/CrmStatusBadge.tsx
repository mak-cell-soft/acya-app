"use client";

import React from "react";

const STATUS_STYLES: Record<string, string> = {
  // Customer statuses
  Prospect: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  Active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  Inactive: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  Former: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",

  // Opportunity stages
  NewLead: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  Qualified: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  DemoScheduled: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  ProposalSent: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  Negotiation: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  Won: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  Lost: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",

  // Activities
  Pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  Completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  Cancelled: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30",
  High: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  Medium: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  Low: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",

  // Roles
  SUPER_ADMIN: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  ACCOUNT_MANAGER: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  SALES: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  SUPPORT: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  VIEWER: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
};

export const CRM_LABELS: Record<string, string> = {
  Prospect: "Prospect",
  Active: "Actif",
  Inactive: "Inactif",
  Former: "Ancien",
  NewLead: "Nouveau Lead",
  Qualified: "Qualifié",
  DemoScheduled: "Démo planifiée",
  ProposalSent: "Devis envoyé",
  Negotiation: "Négociation",
  Won: "Gagné",
  Lost: "Perdu",
  Inbound: "Entrant",
  Outbound: "Prospection",
  Referral: "Recommandation",
  Partner: "Partenaire",
  Event: "Événement / Salon",
  Website: "Site web",
  SocialMedia: "Réseaux sociaux",
  Other: "Autre",
  Manager: "Direction / Gérant",
  Accountant: "Comptabilité",
  Technical: "Technique / IT",
  Commercial: "Commercial",
  Operations: "Opérations",
  Pending: "À faire",
  Completed: "Terminé",
  Cancelled: "Annulé",
  High: "Haute",
  Medium: "Moyenne",
  Low: "Basse",
  Call: "Appel",
  Meeting: "Réunion",
  Task: "Tâche",
  Reminder: "Rappel",
  Demo: "Démo",
  Note: "Note interne",
  Email: "Email",
  StatusChange: "Statut",
  Conversion: "Conversion",
  New: "Nouveau",
  InProgress: "En cours",
  WaitingForCustomer: "Attente client",
  Resolved: "Résolu",
  Closed: "Fermé",
};

export function CrmStatusBadge({
  value,
  label,
  className = "",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const style =
    STATUS_STYLES[value] ??
    "bg-secondary text-secondary-foreground border-border";

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${style} ${className}`}
    >
      {label ?? CRM_LABELS[value] ?? value}
    </span>
  );
}
