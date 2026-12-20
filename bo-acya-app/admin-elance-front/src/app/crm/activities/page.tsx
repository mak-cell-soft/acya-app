"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";
import { CRM_LABELS, CrmStatusBadge } from "@/components/crm/CrmStatusBadge";
import type {
  AssignableUserDto,
  CrmActivityDto,
  CrmActivityPriority,
  CrmActivityType,
  CrmCustomerListItemDto,
} from "@/types/crm";

type FilterMode = "pending" | "overdue" | "mine" | "completed" | "all";

export default function CrmActivitiesPage() {
  const { hasPermission } = useAuth();
  const { formatDateTime } = useI18n();

  const [activities, setActivities] = useState<CrmActivityDto[]>([]);
  const [customers, setCustomers] = useState<CrmCustomerListItemDto[]>([]);
  const [staff, setStaff] = useState<AssignableUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterMode>("pending");

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [type, setType] = useState<CrmActivityType>("Call");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<CrmActivityPriority>("Medium");
  const [assignedToUserId, setAssignedToUserId] = useState("");

  // Complete modal
  const [completingActivity, setCompletingActivity] = useState<CrmActivityDto | null>(null);
  const [completionNotes, setCompletionNotes] = useState("");

  const loadActivities = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter === "pending") params.set("status", "Pending");
      if (filter === "overdue") params.set("overdueOnly", "true");
      if (filter === "mine") {
        params.set("mineOnly", "true");
        params.set("status", "Pending");
      }
      if (filter === "completed") params.set("status", "Completed");

      const res = await apiFetch(`admin/crm/activities?${params.toString()}`);
      if (res.ok) setActivities(await res.json());
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadActivities();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadActivities]);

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !title.trim() || !dueDate) return;
    const res = await apiFetch("admin/crm/activities", {
      method: "POST",
      body: JSON.stringify({
        customerId: Number(customerId),
        type,
        title: title.trim(),
        description: description.trim() || null,
        dueDate: new Date(dueDate).toISOString(),
        priority,
        assignedToUserId: assignedToUserId ? Number(assignedToUserId) : null,
      }),
    });
    if (res.ok) {
      setShowCreate(false);
      setTitle("");
      setDescription("");
      loadActivities();
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingActivity) return;
    const res = await apiFetch(`admin/crm/activities/${completingActivity.id}/complete`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "Completed",
        completionNotes: completionNotes.trim() || null,
        logInteraction: true,
      }),
    });
    if (res.ok) {
      setCompletingActivity(null);
      setCompletionNotes("");
      loadActivities();
    }
  };

  const handleDelete = async (id: number) => {
    const res = await apiFetch(`admin/crm/activities/${id}`, { method: "DELETE" });
    if (res.ok) loadActivities();
  };

  const overdueCount = activities.filter((a) => a.isOverdue).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Activités &amp; Relances
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Appels planifiés, réunions, démonstrations, tâches et alertes de retard.
          </p>
        </div>
        {hasPermission("crm.write") && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl bg-primary text-primary-foreground hover:opacity-90 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" /> Planifier une activité
          </button>
        )}
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 flex-wrap">
        {(
          [
            { id: "pending", label: "À faire" },
            { id: "overdue", label: "En retard" },
            { id: "mine", label: "Mes activités" },
            { id: "completed", label: "Terminées" },
            { id: "all", label: "Toutes" },
          ] as { id: FilterMode; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              filter === tab.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
        {overdueCount > 0 && filter !== "completed" && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 ml-2">
            <AlertTriangle className="w-3.5 h-3.5" /> {overdueCount} en retard
          </span>
        )}
      </div>

      {/* Activity List */}
      <div className="glass-panel rounded-2xl divide-y divide-border">
        {loading ? (
          <div className="py-12 text-center text-muted-foreground">Chargement des activités...</div>
        ) : activities.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <CalendarClock className="w-8 h-8 mx-auto mb-2 opacity-40" />
            Aucune activité dans cette vue.
          </div>
        ) : (
          activities.map((act) => (
            <div
              key={act.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-secondary/30 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <CrmStatusBadge value={act.status} />
                  <CrmStatusBadge value={act.priority} />
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-secondary text-muted-foreground">
                    {CRM_LABELS[act.type] ?? act.type}
                  </span>
                  {act.isOverdue && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400">
                      EN RETARD
                    </span>
                  )}
                  <span className="font-semibold text-sm text-foreground">{act.title}</span>
                </div>

                <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                  <Link
                    href={`/crm/customers/${act.customerId}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {act.customerName}
                  </Link>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    Échéance : {formatDateTime(act.dueDate)}
                  </span>
                  {act.assignedToName && (
                    <>
                      <span>·</span>
                      <span>Assigné à {act.assignedToName}</span>
                    </>
                  )}
                </div>

                {(act.completionNotes || act.description) && (
                  <p className="text-xs text-muted-foreground">
                    {act.completionNotes ? `Compte-rendu : ${act.completionNotes}` : act.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {act.status === "Pending" && hasPermission("crm.write") && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompletingActivity(act);
                      setCompletionNotes("");
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Terminer
                  </button>
                )}
                {hasPermission("crm.write") && (
                  <button
                    type="button"
                    onClick={() => handleDelete(act.id)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-secondary cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal: Schedule Activity */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h2 className="font-semibold text-foreground">Planifier une activité</h2>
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
                  <option value="">Choisir une entreprise...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.companyName}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as CrmActivityType)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="Call">Appel</option>
                    <option value="Meeting">Réunion</option>
                    <option value="Demo">Démo</option>
                    <option value="Task">Tâche</option>
                    <option value="Reminder">Rappel</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Priorité</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as CrmActivityPriority)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="Low">Basse</option>
                    <option value="Medium">Moyenne</option>
                    <option value="High">Haute</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Objet *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Rappel signature contrat annuel"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Échéance *</label>
                  <input
                    required
                    type="datetime-local"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Assigné à</label>
                  <select
                    value={assignedToUserId}
                    onChange={(e) => setAssignedToUserId(e.target.value)}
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
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm rounded-xl border border-border cursor-pointer">
                  Annuler
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-xl bg-primary text-primary-foreground cursor-pointer">
                  Planifier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Complete Activity with Notes */}
      {completingActivity && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h3 className="font-semibold text-foreground">Clôturer l&apos;activité</h3>
              <button type="button" onClick={() => setCompletingActivity(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleCompleteSubmit} className="p-6 space-y-4">
              <p className="text-sm text-foreground font-medium">{completingActivity.title}</p>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">
                  Compte-rendu (ajouté automatiquement à la timeline client)
                </label>
                <textarea
                  rows={3}
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  placeholder="Résultat de l'appel / réunion..."
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCompletingActivity(null)} className="px-4 py-2 text-sm rounded-xl border border-border cursor-pointer">
                  Annuler
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-xl bg-emerald-600 text-white cursor-pointer">
                  Marquer terminée
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
