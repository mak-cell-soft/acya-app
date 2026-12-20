"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";
import { CRM_LABELS, CrmStatusBadge } from "@/components/crm/CrmStatusBadge";
import type {
  AssignableUserDto,
  CrmChannelType,
  CrmContactRole,
  CrmCustomerListItemDto,
  CrmCustomerStatus,
  CrmLeadSource,
  CrmPagedResult,
} from "@/types/crm";

const STATUSES: CrmCustomerStatus[] = ["Prospect", "Active", "Inactive", "Former"];
const LEAD_SOURCES: CrmLeadSource[] = [
  "Inbound",
  "Outbound",
  "Referral",
  "Partner",
  "Event",
  "Website",
  "SocialMedia",
  "Other",
];
const CONTACT_ROLES: CrmContactRole[] = [
  "Manager",
  "Accountant",
  "Technical",
  "Commercial",
  "Operations",
  "Other",
];

export default function CrmCustomersPage() {
  const { hasPermission } = useAuth();
  const { formatCurrency } = useI18n();

  const [data, setData] = useState<CrmPagedResult<CrmCustomerListItemDto> | null>(null);
  const [staff, setStaff] = useState<AssignableUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("");
  const [tenantFilter, setTenantFilter] = useState<string>("");
  const [page, setPage] = useState(1);

  // Create modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [status, setStatus] = useState<CrmCustomerStatus>("Prospect");
  const [leadSource, setLeadSource] = useState<CrmLeadSource>("Inbound");
  const [industry, setIndustry] = useState("Bois & Menuiserie");
  const [taxId, setTaxId] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [website, setWebsite] = useState("");
  const [ownerUserId, setOwnerUserId] = useState<string>("");
  const [internalNotes, setInternalNotes] = useState("");
  const [channels, setChannels] = useState<{ channelType: CrmChannelType; value: string; label: string }[]>([
    { channelType: "Phone", value: "", label: "Principal" },
    { channelType: "Email", value: "", label: "Principal" },
  ]);
  const [contactFirstName, setContactFirstName] = useState("");
  const [contactLastName, setContactLastName] = useState("");
  const [contactRole, setContactRole] = useState<CrmContactRole>("Manager");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", "20");
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (sourceFilter) params.set("leadSource", sourceFilter);
      if (tenantFilter === "linked") params.set("hasTenant", "true");
      if (tenantFilter === "unlinked") params.set("hasTenant", "false");

      const res = await apiFetch(`admin/crm/customers?${params.toString()}`);
      if (!res.ok) throw new Error("Échec du chargement des clients CRM");
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, sourceFilter, tenantFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchCustomers, 180);
    return () => clearTimeout(timer);
  }, [fetchCustomers]);

  useEffect(() => {
    apiFetch("admin/users/assignable")
      .then((r) => (r.ok ? r.json() : []))
      .then(setStaff)
      .catch(() => {});
  }, []);

  const resetForm = () => {
    setCompanyName("");
    setStatus("Prospect");
    setLeadSource("Inbound");
    setIndustry("Bois & Menuiserie");
    setTaxId("");
    setAddress("");
    setCity("");
    setGovernorate("");
    setWebsite("");
    setOwnerUserId("");
    setInternalNotes("");
    setChannels([
      { channelType: "Phone", value: "", label: "Principal" },
      { channelType: "Email", value: "", label: "Principal" },
    ]);
    setContactFirstName("");
    setContactLastName("");
    setContactRole("Manager");
    setContactPhone("");
    setContactEmail("");
    setFormError("");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      setFormError("Le nom de l'entreprise est obligatoire.");
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      const validChannels = channels
        .filter((c) => c.value.trim())
        .map((c, idx) => ({
          channelType: c.channelType,
          value: c.value.trim(),
          label: c.label.trim() || "Principal",
          isPrimary: idx < 2,
        }));

      const payload: Record<string, unknown> = {
        companyName: companyName.trim(),
        status,
        leadSource,
        industry: industry.trim() || null,
        taxId: taxId.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        governorate: governorate.trim() || null,
        country: "Tunisie",
        website: website.trim() || null,
        ownerUserId: ownerUserId ? Number(ownerUserId) : null,
        internalNotes: internalNotes.trim() || null,
        initialChannels: validChannels,
      };

      if (contactFirstName.trim()) {
        payload.initialContact = {
          firstName: contactFirstName.trim(),
          lastName: contactLastName.trim() || "-",
          role: contactRole,
          phone: contactPhone.trim() || null,
          email: contactEmail.trim() || null,
          isPrimary: true,
        };
      }

      const res = await apiFetch("admin/crm/customers", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.message || "Impossible de créer la fiche client.");
      }

      setIsCreateOpen(false);
      resetForm();
      fetchCustomers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erreur lors de la création.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Clients &amp; Prospects
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Répertoire central ACYA des entreprises, prospects, contacts et tenants Élancé associés.
          </p>
        </div>
        {hasPermission("crm.write") && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setIsCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.96] transition-[opacity,transform] cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Nouveau Client / Prospect
          </button>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher entreprise, contact, email, téléphone, ville, slug tenant..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="">Toutes les sources</option>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {CRM_LABELS[s] ?? s}
              </option>
            ))}
          </select>
          <select
            value={tenantFilter}
            onChange={(e) => {
              setTenantFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="">Tous (avec ou sans tenant)</option>
            <option value="linked">Tenant Élancé associé</option>
            <option value="unlinked">Sans tenant (Prospect / Externe)</option>
          </select>
        </div>

        {/* Status Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setStatusFilter("");
              setPage(1);
            }}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              statusFilter === ""
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary/60 text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            Tous ({data?.totalCount ?? 0})
          </button>
          {STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                statusFilter === st
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary/60 text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {CRM_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground font-mono">
                <th className="py-3.5 px-4">Entreprise</th>
                <th className="py-3.5 px-4">Statut &amp; Source</th>
                <th className="py-3.5 px-4">Contact principal</th>
                <th className="py-3.5 px-4">Tenant Élancé</th>
                <th className="py-3.5 px-4">Pipeline</th>
                <th className="py-3.5 px-4">Responsable</th>
                <th className="py-3.5 px-4 text-right">Fiche 360°</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground">
                    Chargement du répertoire CRM...
                  </td>
                </tr>
              ) : !data?.items.length ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground">
                    <Building2 className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    Aucun client ou prospect trouvé.
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                  <tr key={item.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="py-3.5 px-4">
                      <Link
                        href={`/crm/customers/${item.id}`}
                        className="font-semibold text-foreground hover:text-primary transition-colors block"
                      >
                        {item.companyName}
                      </Link>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                        {item.city && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {item.city}
                          </span>
                        )}
                        {item.industry && <span>{item.industry}</span>}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col items-start gap-1">
                        <CrmStatusBadge value={item.status} />
                        <span className="text-[11px] text-muted-foreground">
                          {CRM_LABELS[item.leadSource] ?? item.leadSource}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="space-y-0.5 text-xs">
                        {item.primaryContactName && (
                          <div className="font-medium text-foreground flex items-center gap-1.5">
                            <User className="w-3 h-3 text-muted-foreground" />
                            {item.primaryContactName}
                            {item.contactsCount > 1 && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-secondary text-muted-foreground">
                                +{item.contactsCount - 1}
                              </span>
                            )}
                          </div>
                        )}
                        {item.primaryPhone && (
                          <div className="text-muted-foreground flex items-center gap-1.5 font-mono">
                            <Phone className="w-3 h-3" /> {item.primaryPhone}
                          </div>
                        )}
                        {item.primaryEmail && (
                          <div className="text-muted-foreground flex items-center gap-1.5 truncate max-w-[200px]">
                            <Mail className="w-3 h-3 shrink-0" /> {item.primaryEmail}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {item.enterpriseSlug ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs font-mono">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{item.enterpriseSlug}</span>
                          {item.enterprisePlan && (
                            <span className="opacity-75">· {item.enterprisePlan}</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">Non provisionné</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs">
                      {item.openOpportunitiesCount > 0 ? (
                        <div>
                          <div className="font-semibold text-foreground">
                            {formatCurrency(item.openPipelineValue)}
                          </div>
                          <div className="text-muted-foreground">
                            {item.openOpportunitiesCount} opp. ouverte(s)
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                      {item.overdueActivitiesCount > 0 && (
                        <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-semibold">
                          {item.overdueActivitiesCount} relance(s) en retard
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-muted-foreground">
                      {item.ownerName ?? "Non assigné"}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/crm/customers/${item.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-secondary text-secondary-foreground hover:bg-primary hover:text-primary-foreground transition-colors"
                      >
                        Ouvrir
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border text-xs text-muted-foreground">
            <span>
              Page {data.page} sur {data.totalPages} ({data.totalCount} fiches)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-border hover:bg-secondary disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-border hover:bg-secondary disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Customer / Prospect Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border sticky top-0 bg-card z-10">
              <h2 className="text-lg font-semibold text-foreground">Nouveau Client / Prospect</h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-5">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Raison sociale / Entreprise *
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Ex: Société Atlas Bois SARL"
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Statut</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CrmCustomerStatus)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {CRM_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Source d&apos;acquisition
                  </label>
                  <select
                    value={leadSource}
                    onChange={(e) => setLeadSource(e.target.value as CrmLeadSource)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    {LEAD_SOURCES.map((ls) => (
                      <option key={ls} value={ls}>
                        {CRM_LABELS[ls]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Secteur</label>
                  <input
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Matricule Fiscal
                  </label>
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="1234567/A/M/000"
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Adresse</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Zone industrielle, rue..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Ville</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Gouvernorat
                  </label>
                  <input
                    type="text"
                    value={governorate}
                    onChange={(e) => setGovernorate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Site web</label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Responsable ACYA
                  </label>
                  <select
                    value={ownerUserId}
                    onChange={(e) => setOwnerUserId(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="">Moi-même (par défaut)</option>
                    {staff.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.displayName} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Multiple Phones & Emails */}
              <div className="space-y-2.5 pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Téléphones &amp; Emails de l&apos;entreprise
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setChannels((prev) => [...prev, { channelType: "Phone", value: "", label: "Autre" }])
                    }
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    + Ajouter un canal
                  </button>
                </div>
                {channels.map((ch, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <select
                      value={ch.channelType}
                      onChange={(e) => {
                        const next = [...channels];
                        next[idx].channelType = e.target.value as CrmChannelType;
                        setChannels(next);
                      }}
                      className="col-span-3 px-2.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                    >
                      <option value="Phone">Téléphone</option>
                      <option value="Mobile">Mobile</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Email">Email</option>
                    </select>
                    <input
                      type="text"
                      value={ch.value}
                      onChange={(e) => {
                        const next = [...channels];
                        next[idx].value = e.target.value;
                        setChannels(next);
                      }}
                      placeholder={ch.channelType === "Email" ? "contact@societe.tn" : "+216 ..."}
                      className="col-span-6 px-3 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                    />
                    <input
                      type="text"
                      value={ch.label}
                      onChange={(e) => {
                        const next = [...channels];
                        next[idx].label = e.target.value;
                        setChannels(next);
                      }}
                      placeholder="Libellé"
                      className="col-span-3 px-2.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                    />
                  </div>
                ))}
              </div>

              {/* Initial Contact Person */}
              <div className="space-y-3 pt-2 border-t border-border">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block">
                  Interlocuteur principal (optionnel)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={contactFirstName}
                    onChange={(e) => setContactFirstName(e.target.value)}
                    placeholder="Prénom"
                    className="px-3 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                  />
                  <input
                    type="text"
                    value={contactLastName}
                    onChange={(e) => setContactLastName(e.target.value)}
                    placeholder="Nom"
                    className="px-3 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                  />
                  <select
                    value={contactRole}
                    onChange={(e) => setContactRole(e.target.value as CrmContactRole)}
                    className="px-3 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                  >
                    {CONTACT_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {CRM_LABELS[r]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Téléphone direct"
                    className="px-3 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                  />
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Email direct"
                    className="sm:col-span-2 px-3 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Notes internes
                </label>
                <textarea
                  rows={3}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="Contexte commercial, besoins spécifiques, volume bois..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-sm rounded-xl border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-medium rounded-xl bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Création..." : "Créer la fiche"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
