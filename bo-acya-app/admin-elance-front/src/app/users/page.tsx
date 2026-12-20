"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Plus,
  Shield,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { useI18n } from "@/i18n/I18nProvider";
import { CrmStatusBadge } from "@/components/crm/CrmStatusBadge";
import type { AdminUserDto } from "@/types/crm";

const ROLES = ["SUPER_ADMIN", "ACCOUNT_MANAGER", "SALES", "SUPPORT", "VIEWER"];

const ROLE_DESC: Record<string, string> = {
  SUPER_ADMIN: "Accès complet plateforme, tenants, facturation, backups, CRM et gestion d'équipe.",
  ACCOUNT_MANAGER: "CRM complet, pipeline, conversion prospects, tickets support, lecture tenants & facturation.",
  SALES: "Gestion prospects/clients CRM, pipeline commercial, activités et conversion.",
  SUPPORT: "Lecture CRM, consignation interactions/activités et suivi des tickets support.",
  VIEWER: "Consultation en lecture seule du tableau de bord, CRM et tickets.",
};

export default function AdminUsersPage() {
  const { formatDate } = useI18n();
  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Create user modal
  const [showCreate, setShowCreate] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("SALES");
  const [password, setPassword] = useState("");

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<AdminUserDto | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch("admin/users");
      if (!res.ok) throw new Error("Accès refusé ou erreur de chargement.");
      setUsers(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await apiFetch("admin/users", {
      method: "POST",
      body: JSON.stringify({
        username: username.trim(),
        fullName: fullName.trim() || null,
        email: email.trim() || null,
        role,
        password,
        isActive: true,
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.message || "Erreur lors de la création.");
      return;
    }
    setShowCreate(false);
    setUsername("");
    setFullName("");
    setEmail("");
    setPassword("");
    notify("Collaborateur créé.");
    loadUsers();
  };

  const handleRoleChange = async (user: AdminUserDto, newRole: string) => {
    setError("");
    const res = await apiFetch(`admin/users/${user.id}`, {
      method: "PUT",
      body: JSON.stringify({ role: newRole }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.message || "Modification impossible.");
      return;
    }
    notify(`Rôle mis à jour pour ${user.username}.`);
    loadUsers();
  };

  const handleToggleActive = async (user: AdminUserDto) => {
    setError("");
    const res = await apiFetch(`admin/users/${user.id}`, {
      method: "PUT",
      body: JSON.stringify({ isActive: !user.isActive }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.message || "Action impossible.");
      return;
    }
    notify(user.isActive ? "Compte désactivé." : "Compte réactivé.");
    loadUsers();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 8) return;
    const res = await apiFetch(`admin/users/${resetTarget.id}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ newPassword }),
    });
    if (res.ok) {
      setResetTarget(null);
      setNewPassword("");
      notify("Mot de passe réinitialisé.");
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl bg-emerald-600 text-white text-sm font-medium shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Équipe ACYA &amp; Permissions (RBAC)
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Gestion des collaborateurs backoffice, rôles et périmètres d&apos;autorisation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl bg-primary text-primary-foreground hover:opacity-90 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Ajouter un collaborateur
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Staff Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-xs uppercase font-mono text-muted-foreground">
                <th className="py-3.5 px-4">Collaborateur</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4">Rôle</th>
                <th className="py-3.5 px-4">Statut</th>
                <th className="py-3.5 px-4">Créé le</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    Chargement de l&apos;équipe...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-secondary/30">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-foreground">{u.fullName || u.username}</div>
                      <div className="text-xs font-mono text-muted-foreground">@{u.username}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-muted-foreground">{u.email || "—"}</td>
                    <td className="py-3.5 px-4">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value)}
                        className="px-2.5 py-1 text-xs rounded-lg bg-background border border-border text-foreground font-mono"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      <CrmStatusBadge value={u.isActive ? "Active" : "Inactive"} label={u.isActive ? "Actif" : "Désactivé"} />
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-muted-foreground">
                      {formatDate(u.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword("");
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80 cursor-pointer"
                          title="Réinitialiser le mot de passe"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Mot de passe
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80 cursor-pointer"
                        >
                          {u.isActive ? (
                            <>
                              <UserX className="w-3.5 h-3.5 text-rose-500" /> Désactiver
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-emerald-500" /> Activer
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Reference Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {ROLES.map((r) => (
          <div key={r} className="glass-panel rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary" />
              <CrmStatusBadge value={r} />
            </div>
            <p className="text-xs text-muted-foreground">{ROLE_DESC[r]}</p>
          </div>
        ))}
      </div>

      {/* Create Staff Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h2 className="font-semibold text-foreground">Nouveau collaborateur ACYA</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Nom d&apos;utilisateur *</label>
                <input
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ex: amira.sales"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Nom complet</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Amira Ben Salem"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="amira@acya.site"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Rôle</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground font-mono"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">
                  Mot de passe initial (8 caractères min.) *
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm rounded-xl border border-border cursor-pointer">
                  Annuler
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-xl bg-primary text-primary-foreground cursor-pointer">
                  Créer le compte
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h3 className="font-semibold text-foreground">
                Réinitialiser le mot de passe ({resetTarget.username})
              </h3>
              <button type="button" onClick={() => setResetTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-6 space-y-4">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">
                  Nouveau mot de passe (8 caractères min.) *
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetTarget(null)} className="px-4 py-2 text-sm rounded-xl border border-border cursor-pointer">
                  Annuler
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-xl bg-primary text-primary-foreground cursor-pointer">
                  Confirmer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
