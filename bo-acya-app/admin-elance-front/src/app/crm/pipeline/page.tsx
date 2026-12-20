"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Kanban,
  LayoutList,
  Plus,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";
import { CRM_LABELS, CrmStatusBadge } from "@/components/crm/CrmStatusBadge";
import type {
  AssignableUserDto,
  CrmCustomerListItemDto,
  CrmLeadSource,
  CrmOpportunityDto,
  CrmOpportunityStage,
} from "@/types/crm";

const STAGES: CrmOpportunityStage[] = [
  "NewLead",
  "Qualified",
  "DemoScheduled",
  "ProposalSent",
  "Negotiation",
  "Won",
  "Lost",
];

export default function CrmPipelinePage() {
  const { hasPermission } = useAuth();
  const { formatCurrency, formatDate } = useI18n();

  const [opportunities, setOpportunities] = useState<CrmOpportunityDto[]>([]);
  const [customers, setCustomers] = useState<CrmCustomerListItemDto[]>([]);
  const [staff, setStaff] = useState<AssignableUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [title, setTitle] = useState("");
  const [stage, setStage] = useState<CrmOpportunityStage>("NewLead");
  const [expectedRevenue, setExpectedRevenue] = useState("1500");
  const [probability, setProbability] = useState("25");
  const [expectedCloseDate, setExpectedCloseDate] = useState("");
  const [leadSource, setLeadSource] = useState<CrmLeadSource>("Inbound");
  const [ownerUserId, setOwnerUserId] = useState("");
  const [notes, setNotes] = useState("");

  const loadPipeline = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      const res = await apiFetch(`admin/crm/opportunities?${params.toString()}`);
      if (res.ok) setOpportunities(await res.json());
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(loadPipeline, 180);
    return () => clearTimeout(timer);
  }, [loadPipeline]);

  useEffect(() => {
    apiFetch("admin/crm/customers?page=1&pageSize=100")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setCustomers(d.items ?? []))
      .catch(() => {});
    apiFetch("admin/users/assignable")
      .then((r) => (r.ok ? r.json() : []))
      .then(setStaff)
      .catch(() => {});
  }, []);

  const handleStageChange = async (oppId: number, newStage: CrmOpportunityStage) => {
    const res = await apiFetch(`admin/crm/opportunities/${oppId}/stage`, {
      method: "PATCH",
      body: JSON.stringify({ stage: newStage }),
    });
    if (res.ok) loadPipeline();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !title.trim()) return;
    const res = await apiFetch("admin/crm/opportunities", {
      method: "POST",
      body: JSON.stringify({
        customerId: Number(customerId),
        title: title.trim(),
        stage,
        expectedRevenue: Number(expectedRevenue) || 0,
        currency: "TND",
        probability: Number(probability) || 20,
        expectedCloseDate: expectedCloseDate ? new Date(expectedCloseDate).toISOString() : null,
        leadSource,
        ownerUserId: ownerUserId ? Number(ownerUserId) : null,
        notes: notes.trim() || null,
      }),
    });
    if (res.ok) {
      setShowCreate(false);
      setTitle("");
      setNotes("");
      loadPipeline();
    }
  };

  const openOpps = opportunities.filter((o) => o.stage !== "Won" && o.stage !== "Lost");
  const totalOpenValue = openOpps.reduce((s, o) => s + o.expectedRevenue, 0);
  const weightedValue = openOpps.reduce((s, o) => s + (o.expectedRevenue * o.probability) / 100, 0);
  const wonValue = opportunities.filter((o) => o.stage === "Won").reduce((s, o) => s + o.expectedRevenue, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Pipeline Commercial
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Suivi des opportunités, prévisions de chiffre d&apos;affaires et avancement par étape.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex rounded-xl border border-border bg-secondary/60 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                viewMode === "kanban" ? "bg-card text-primary shadow-sm" : "text-muted-foreground"
              }`}
            >
              <Kanban className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                viewMode === "list" ? "bg-card text-primary shadow-sm" : "text-muted-foreground"
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" /> Liste
            </button>
          </div>
          {hasPermission("crm.pipeline") && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-primary text-primary-foreground hover:opacity-90 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Nouvelle opportunité
            </button>
          )}
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs uppercase text-muted-foreground">Pipeline ouvert</span>
            <p className="text-2xl font-bold font-mono tabular-nums text-foreground mt-1">
              {formatCurrency(totalOpenValue)}
            </p>
          </div>
          <span className="text-xs font-mono text-muted-foreground">{openOpps.length} deals</span>
        </div>
        <div className="glass-panel rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs uppercase text-muted-foreground">Revenu pondéré</span>
            <p className="text-2xl font-bold font-mono tabular-nums text-violet-600 dark:text-violet-400 mt-1">
              {formatCurrency(weightedValue)}
            </p>
          </div>
          <TrendingUp className="w-5 h-5 text-violet-500" />
        </div>
        <div className="glass-panel rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs uppercase text-muted-foreground">Affaires gagnées</span>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {formatCurrency(wonValue)}
            </p>
          </div>
          <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
            {opportunities.filter((o) => o.stage === "Won").length} gagnée(s)
          </span>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrer par titre ou entreprise..."
          className="w-full pl-10 pr-4 py-2 text-sm rounded-xl bg-card border border-border text-foreground"
        />
      </div>

      {/* Kanban or List */}
      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Chargement du pipeline...</div>
      ) : viewMode === "kanban" ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STAGES.map((st) => {
            const items = opportunities.filter((o) => o.stage === st);
            const stageSum = items.reduce((s, o) => s + o.expectedRevenue, 0);
            return (
              <div
                key={st}
                className="w-72 shrink-0 glass-panel rounded-2xl p-3.5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <CrmStatusBadge value={st} />
                  <span className="text-xs font-mono tabular-nums text-muted-foreground">
                    {items.length} · {formatCurrency(stageSum)}
                  </span>
                </div>
                <div className="space-y-2.5 min-h-[120px]">
                  {items.length === 0 ? (
                    <div className="text-xs text-muted-foreground text-center py-6 opacity-60">
                      Aucune opportunité
                    </div>
                  ) : (
                    items.map((opp) => (
                      <div
                        key={opp.id}
                        className="p-3 rounded-xl border border-border bg-background/80 space-y-2 hover:border-primary/40 transition-colors"
                      >
                        <Link
                          href={`/crm/customers/${opp.customerId}`}
                          className="text-xs font-medium text-primary hover:underline block truncate"
                        >
                          {opp.customerName}
                        </Link>
                        <div className="font-semibold text-sm text-foreground">{opp.title}</div>
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="font-bold text-foreground">
                            {formatCurrency(opp.expectedRevenue)}
                          </span>
                          <span className="text-muted-foreground">{opp.probability}%</span>
                        </div>
                        {opp.expectedCloseDate && (
                          <div className="text-[11px] text-muted-foreground">
                            Clôture : {formatDate(opp.expectedCloseDate)}
                          </div>
                        )}
                        {hasPermission("crm.pipeline") && (
                          <select
                            value={opp.stage}
                            onChange={(e) => handleStageChange(opp.id, e.target.value as CrmOpportunityStage)}
                            className="w-full mt-1 px-2 py-1 text-[11px] rounded-lg bg-secondary border border-border text-foreground cursor-pointer"
                          >
                            {STAGES.map((target) => (
                              <option key={target} value={target}>
                                → {CRM_LABELS[target]}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary/40 text-xs uppercase font-mono text-muted-foreground">
                  <th className="py-3 px-4">Opportunité</th>
                  <th className="py-3 px-4">Entreprise</th>
                  <th className="py-3 px-4">Étape</th>
                  <th className="py-3 px-4">Revenu estimé</th>
                  <th className="py-3 px-4">Probabilité</th>
                  <th className="py-3 px-4">Clôture</th>
                  <th className="py-3 px-4">Responsable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {opportunities.map((opp) => (
                  <tr key={opp.id} className="hover:bg-secondary/30">
                    <td className="py-3 px-4 font-semibold text-foreground">{opp.title}</td>
                    <td className="py-3 px-4">
                      <Link href={`/crm/customers/${opp.customerId}`} className="text-primary hover:underline">
                        {opp.customerName}
                      </Link>
                    </td>
                    <td className="py-3 px-4">
                      {hasPermission("crm.pipeline") ? (
                        <select
                          value={opp.stage}
                          onChange={(e) => handleStageChange(opp.id, e.target.value as CrmOpportunityStage)}
                          className="px-2 py-1 text-xs rounded-lg bg-background border border-border text-foreground"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>{CRM_LABELS[st]}</option>
                          ))}
                        </select>
                      ) : (
                        <CrmStatusBadge value={opp.stage} />
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold">
                      {formatCurrency(opp.expectedRevenue)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">{opp.probability}%</td>
                    <td className="py-3 px-4 text-xs font-mono text-muted-foreground">
                      {opp.expectedCloseDate ? formatDate(opp.expectedCloseDate) : "—"}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">{opp.ownerName ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: New Opportunity */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h2 className="font-semibold text-foreground">Nouvelle opportunité commerciale</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Client / Prospect *</label>
                <select
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                >
                  <option value="">Sélectionner une entreprise...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} ({CRM_LABELS[c.status]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Titre *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Déploiement Élancé Pro (3 sites)"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Étape</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as CrmOpportunityStage)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>{CRM_LABELS[st]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Source</label>
                  <select
                    value={leadSource}
                    onChange={(e) => setLeadSource(e.target.value as CrmLeadSource)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    {(["Inbound", "Outbound", "Referral", "Partner", "Event", "Website", "SocialMedia", "Other"] as CrmLeadSource[]).map((ls) => (
                      <option key={ls} value={ls}>{CRM_LABELS[ls]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Revenu estimé (TND)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={expectedRevenue}
                    onChange={(e) => setExpectedRevenue(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Probabilité (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={probability}
                    onChange={(e) => setProbability(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Clôture estimée</label>
                  <input
                    type="date"
                    value={expectedCloseDate}
                    onChange={(e) => setExpectedCloseDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Responsable</label>
                  <select
                    value={ownerUserId}
                    onChange={(e) => setOwnerUserId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="">Moi-même</option>
                    {staff.map((u) => (
                      <option key={u.id} value={u.id}>{u.displayName}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm rounded-xl border border-border cursor-pointer">
                  Annuler
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-xl bg-primary text-primary-foreground cursor-pointer">
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
