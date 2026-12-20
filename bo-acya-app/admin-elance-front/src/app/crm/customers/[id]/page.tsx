"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Globe,
  Kanban,
  Link2,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";
import { CRM_LABELS, CrmStatusBadge } from "@/components/crm/CrmStatusBadge";
import type {
  AssignableUserDto,
  CrmActivityPriority,
  CrmActivityType,
  CrmChannelType,
  CrmContactRole,
  CrmCustomerDetailDto,
  CrmCustomerStatus,
  CrmInteractionType,
  CrmLeadSource,
  CrmOpportunityStage,
  CrmTimelineItemDto,
} from "@/types/crm";

interface EnterpriseOption {
  id: number;
  name: string;
  slug: string;
  plan: string;
  status: string;
}

interface TicketItem {
  id: number;
  ticketReference: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  userFullName: string;
  createdAt: string;
}

type ActiveTab = "overview" | "timeline" | "opportunities" | "activities" | "tickets";

export default function CrmCustomerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const customerId = Number(params.id);
  const { hasPermission } = useAuth();
  const { formatCurrency, formatDate, formatDateTime } = useI18n();

  const [customer, setCustomer] = useState<CrmCustomerDetailDto | null>(null);
  const [timeline, setTimeline] = useState<CrmTimelineItemDto[]>([]);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [staff, setStaff] = useState<AssignableUserDto[]>([]);
  const [enterprises, setEnterprises] = useState<EnterpriseOption[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Edit profile state
  const [editMode, setEditMode] = useState(false);
  const [editCompanyName, setEditCompanyName] = useState("");
  const [editStatus, setEditStatus] = useState<CrmCustomerStatus>("Prospect");
  const [editLeadSource, setEditLeadSource] = useState<CrmLeadSource>("Inbound");
  const [editIndustry, setEditIndustry] = useState("");
  const [editTaxId, setEditTaxId] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editGovernorate, setEditGovernorate] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [editOwnerUserId, setEditOwnerUserId] = useState("");
  const [editNotes, setEditNotes] = useState("");

  // Add Channel form
  const [newChannelType, setNewChannelType] = useState<CrmChannelType>("Phone");
  const [newChannelValue, setNewChannelValue] = useState("");
  const [newChannelLabel, setNewChannelLabel] = useState("Principal");

  // Add Contact form
  const [showContactForm, setShowContactForm] = useState(false);
  const [cFirst, setCFirst] = useState("");
  const [cLast, setCLast] = useState("");
  const [cRole, setCRole] = useState<CrmContactRole>("Manager");
  const [cJob, setCJob] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cPrimary, setCPrimary] = useState(false);

  // Add Interaction form
  const [iType, setIType] = useState<CrmInteractionType>("Call");
  const [iSubject, setISubject] = useState("");
  const [iContent, setIContent] = useState("");

  // Add Opportunity modal
  const [showOppModal, setShowOppModal] = useState(false);
  const [oTitle, setOTitle] = useState("");
  const [oStage, setOStage] = useState<CrmOpportunityStage>("Qualified");
  const [oRevenue, setORevenue] = useState("1500");
  const [oProb, setOProb] = useState("40");
  const [oCloseDate, setOCloseDate] = useState("");
  const [oNotes, setONotes] = useState("");

  // Add Activity modal
  const [showActModal, setShowActModal] = useState(false);
  const [aType, setAType] = useState<CrmActivityType>("Call");
  const [aTitle, setATitle] = useState("");
  const [aDesc, setADesc] = useState("");
  const [aDue, setADue] = useState("");
  const [aPriority, setAPriority] = useState<CrmActivityPriority>("Medium");
  const [aAssignee, setAAssignee] = useState("");

  // Link / Convert to Tenant modal
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [selectedEnterpriseId, setSelectedEnterpriseId] = useState("");

  const showSuccess = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadCustomer = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setError("");
    try {
      const [custRes, tlRes] = await Promise.all([
        apiFetch(`admin/crm/customers/${customerId}`),
        apiFetch(`admin/crm/customers/${customerId}/timeline`),
      ]);
      if (!custRes.ok) throw new Error("Client CRM introuvable.");
      const detail: CrmCustomerDetailDto = await custRes.json();
      setCustomer(detail);
      setEditCompanyName(detail.companyName);
      setEditStatus(detail.status);
      setEditLeadSource(detail.leadSource);
      setEditIndustry(detail.industry ?? "");
      setEditTaxId(detail.taxId ?? "");
      setEditAddress(detail.address ?? "");
      setEditCity(detail.city ?? "");
      setEditGovernorate(detail.governorate ?? "");
      setEditWebsite(detail.website ?? "");
      setEditOwnerUserId(detail.ownerUserId ? String(detail.ownerUserId) : "");
      setEditNotes(detail.internalNotes ?? "");

      if (tlRes.ok) setTimeline(await tlRes.json());

      if (detail.enterprise?.slug) {
        const tRes = await apiFetch(
          `admin/support-tickets?tenantSlug=${encodeURIComponent(detail.enterprise.slug)}&page=1&pageSize=30`
        );
        if (tRes.ok) {
          const tData = await tRes.json();
          setTickets(tData.items ?? []);
        }
      } else {
        setTickets([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCustomer();
    }, 0);
    apiFetch("admin/users/assignable")
      .then((r) => (r.ok ? r.json() : []))
      .then(setStaff)
      .catch(() => {});
    return () => clearTimeout(timer);
  }, [loadCustomer]);

  const openLinkModal = async () => {
    setShowLinkModal(true);
    try {
      const res = await apiFetch("admin/enterprise");
      if (res.ok) setEnterprises(await res.json());
    } catch {
      // ignore
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch(`admin/crm/customers/${customerId}`, {
      method: "PUT",
      body: JSON.stringify({
        companyName: editCompanyName.trim(),
        status: editStatus,
        leadSource: editLeadSource,
        industry: editIndustry.trim() || null,
        taxId: editTaxId.trim() || null,
        address: editAddress.trim() || null,
        city: editCity.trim() || null,
        governorate: editGovernorate.trim() || null,
        country: "Tunisie",
        website: editWebsite.trim() || null,
        ownerUserId: editOwnerUserId ? Number(editOwnerUserId) : null,
        internalNotes: editNotes.trim() || null,
      }),
    });
    if (res.ok) {
      setEditMode(false);
      showSuccess("Fiche client mise à jour.");
      loadCustomer();
    }
  };

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelValue.trim()) return;
    const res = await apiFetch(`admin/crm/customers/${customerId}/channels`, {
      method: "POST",
      body: JSON.stringify({
        channelType: newChannelType,
        value: newChannelValue.trim(),
        label: newChannelLabel.trim() || "Principal",
        isPrimary: false,
      }),
    });
    if (res.ok) {
      setNewChannelValue("");
      showSuccess("Canal de contact ajouté.");
      loadCustomer();
    }
  };

  const handleDeleteChannel = async (channelId: number) => {
    const res = await apiFetch(`admin/crm/customers/${customerId}/channels/${channelId}`, {
      method: "DELETE",
    });
    if (res.ok) loadCustomer();
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cFirst.trim() || !cLast.trim()) return;
    const res = await apiFetch(`admin/crm/customers/${customerId}/contacts`, {
      method: "POST",
      body: JSON.stringify({
        firstName: cFirst.trim(),
        lastName: cLast.trim(),
        role: cRole,
        jobTitle: cJob.trim() || null,
        phone: cPhone.trim() || null,
        email: cEmail.trim() || null,
        isPrimary: cPrimary,
      }),
    });
    if (res.ok) {
      setShowContactForm(false);
      setCFirst("");
      setCLast("");
      setCJob("");
      setCPhone("");
      setCEmail("");
      setCPrimary(false);
      showSuccess("Contact ajouté.");
      loadCustomer();
    }
  };

  const handleDeleteContact = async (contactId: number) => {
    const res = await apiFetch(`admin/crm/customers/${customerId}/contacts/${contactId}`, {
      method: "DELETE",
    });
    if (res.ok) loadCustomer();
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iSubject.trim()) return;
    const res = await apiFetch(`admin/crm/customers/${customerId}/interactions`, {
      method: "POST",
      body: JSON.stringify({
        type: iType,
        subject: iSubject.trim(),
        content: iContent.trim() || null,
      }),
    });
    if (res.ok) {
      setISubject("");
      setIContent("");
      showSuccess("Interaction enregistrée dans la timeline.");
      loadCustomer();
    }
  };

  const handleCreateOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oTitle.trim()) return;
    const res = await apiFetch("admin/crm/opportunities", {
      method: "POST",
      body: JSON.stringify({
        customerId,
        title: oTitle.trim(),
        stage: oStage,
        expectedRevenue: Number(oRevenue) || 0,
        currency: "TND",
        probability: Number(oProb) || 30,
        expectedCloseDate: oCloseDate ? new Date(oCloseDate).toISOString() : null,
        leadSource: customer?.leadSource ?? "Other",
        notes: oNotes.trim() || null,
      }),
    });
    if (res.ok) {
      setShowOppModal(false);
      setOTitle("");
      setONotes("");
      showSuccess("Opportunité créée.");
      loadCustomer();
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aTitle.trim() || !aDue) return;
    const res = await apiFetch("admin/crm/activities", {
      method: "POST",
      body: JSON.stringify({
        customerId,
        type: aType,
        title: aTitle.trim(),
        description: aDesc.trim() || null,
        dueDate: new Date(aDue).toISOString(),
        priority: aPriority,
        assignedToUserId: aAssignee ? Number(aAssignee) : null,
      }),
    });
    if (res.ok) {
      setShowActModal(false);
      setATitle("");
      setADesc("");
      showSuccess("Activité planifiée.");
      loadCustomer();
    }
  };

  const handleCompleteActivity = async (activityId: number) => {
    const res = await apiFetch(`admin/crm/activities/${activityId}/complete`, {
      method: "PATCH",
      body: JSON.stringify({ status: "Completed", logInteraction: true }),
    });
    if (res.ok) {
      showSuccess("Activité marquée terminée.");
      loadCustomer();
    }
  };

  const handleLinkTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnterpriseId) return;
    const res = await apiFetch(`admin/crm/customers/${customerId}/link-tenant`, {
      method: "POST",
      body: JSON.stringify({
        enterpriseId: Number(selectedEnterpriseId),
        markAsActive: true,
      }),
    });
    if (res.ok) {
      setShowLinkModal(false);
      showSuccess("Client CRM associé au tenant Élancé !");
      loadCustomer();
    } else {
      const errBody = await res.json().catch(() => ({}));
      setError(errBody.message || "Erreur lors de l'association.");
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-muted-foreground">Chargement de la fiche client 360°...</div>;
  }

  if (!customer) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-muted-foreground">{error || "Client CRM introuvable."}</p>
        <button
          type="button"
          onClick={() => router.push("/crm/customers")}
          className="px-4 py-2 rounded-xl bg-secondary text-secondary-foreground text-sm cursor-pointer"
        >
          Retour à la liste
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl bg-emerald-600 text-white text-sm font-medium shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      {/* Breadcrumb & Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/crm/customers"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Retour aux Clients &amp; Prospects
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{customer.companyName}</h1>
            <CrmStatusBadge value={customer.status} />
            {customer.enterprise && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                <ShieldCheck className="w-3.5 h-3.5" />
                {customer.enterprise.slug}.acya.site · {customer.enterprise.plan}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground flex items-center gap-3 flex-wrap">
            <span>Source : {CRM_LABELS[customer.leadSource] ?? customer.leadSource}</span>
            <span>·</span>
            <span>Créé le {formatDate(customer.createdAt)}</span>
            {customer.convertedAt && (
              <>
                <span>·</span>
                <span>Converti le {formatDate(customer.convertedAt)}</span>
              </>
            )}
            {customer.ownerName && (
              <>
                <span>·</span>
                <span>Responsable : {customer.ownerName}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!customer.enterprise && hasPermission("crm.convert") && (
            <>
              <button
                type="button"
                onClick={openLinkModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border border-primary/40 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                Associer un tenant existant
              </button>
              <Link
                href="/enterprises"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Provisionner Élancé
              </Link>
            </>
          )}
          {hasPermission("crm.write") && (
            <>
              <button
                type="button"
                onClick={() => setShowActModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-card border border-border text-foreground hover:bg-secondary cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Planifier relance
              </button>
              <button
                type="button"
                onClick={() => setShowOppModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-card border border-border text-foreground hover:bg-secondary cursor-pointer"
              >
                <Kanban className="w-3.5 h-3.5" />
                Nouvelle opportunité
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {(
          [
            { id: "overview", label: "Profil & Contacts", icon: Building2 },
            { id: "timeline", label: `Timeline (${timeline.length})`, icon: Clock },
            { id: "opportunities", label: `Opportunités (${customer.opportunities.length})`, icon: Kanban },
            { id: "activities", label: `Activités (${customer.activities.length})`, icon: CalendarClock },
            { id: "tickets", label: `Tickets Support (${tickets.length})`, icon: Ticket },
          ] as { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB: OVERVIEW & CONTACTS */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Company Profile & Internal Notes */}
          <div className="lg:col-span-7 space-y-6">
            <div className="glass-panel rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-foreground">Informations entreprise</h2>
                {hasPermission("crm.write") && !editMode && (
                  <button
                    type="button"
                    onClick={() => setEditMode(true)}
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    Modifier
                  </button>
                )}
              </div>

              {editMode ? (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-xs text-muted-foreground block mb-1">Entreprise</label>
                      <input
                        value={editCompanyName}
                        onChange={(e) => setEditCompanyName(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Statut</label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as CrmCustomerStatus)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      >
                        {(["Prospect", "Active", "Inactive", "Former"] as CrmCustomerStatus[]).map((s) => (
                          <option key={s} value={s}>{CRM_LABELS[s]}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Source</label>
                      <select
                        value={editLeadSource}
                        onChange={(e) => setEditLeadSource(e.target.value as CrmLeadSource)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      >
                        {(["Inbound", "Outbound", "Referral", "Partner", "Event", "Website", "SocialMedia", "Other"] as CrmLeadSource[]).map((s) => (
                          <option key={s} value={s}>{CRM_LABELS[s]}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Secteur</label>
                      <input
                        value={editIndustry}
                        onChange={(e) => setEditIndustry(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Matricule Fiscal</label>
                      <input
                        value={editTaxId}
                        onChange={(e) => setEditTaxId(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs text-muted-foreground block mb-1">Adresse</label>
                      <input
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Ville</label>
                      <input
                        value={editCity}
                        onChange={(e) => setEditCity(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Gouvernorat</label>
                      <input
                        value={editGovernorate}
                        onChange={(e) => setEditGovernorate(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Site web</label>
                      <input
                        value={editWebsite}
                        onChange={(e) => setEditWebsite(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Responsable ACYA</label>
                      <select
                        value={editOwnerUserId}
                        onChange={(e) => setEditOwnerUserId(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      >
                        <option value="">Non assigné</option>
                        {staff.map((u) => (
                          <option key={u.id} value={u.id}>{u.displayName}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs text-muted-foreground block mb-1">Notes internes</label>
                      <textarea
                        rows={3}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditMode(false)}
                      className="px-3.5 py-1.5 text-xs rounded-lg border border-border bg-secondary text-secondary-foreground cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> Enregistrer
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-xs text-muted-foreground block">Secteur</span>
                    <span className="font-medium text-foreground">{customer.industry || "—"}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Matricule Fiscal</span>
                    <span className="font-mono text-foreground">{customer.taxId || "—"}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-xs text-muted-foreground block">Adresse</span>
                    <span className="text-foreground inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                      {[customer.address, customer.city, customer.governorate, customer.country]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Site web</span>
                    {customer.website ? (
                      <a
                        href={customer.website.startsWith("http") ? customer.website : `https://${customer.website}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <Globe className="w-3.5 h-3.5" /> {customer.website}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Responsable ACYA</span>
                    <span className="text-foreground">{customer.ownerName || "Non assigné"}</span>
                  </div>
                  <div className="sm:col-span-2 pt-3 border-t border-border">
                    <span className="text-xs text-muted-foreground block mb-1">Notes internes</span>
                    <p className="text-sm text-foreground whitespace-pre-wrap">
                      {customer.internalNotes || "Aucune note interne."}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Contacts Persons */}
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Users className="w-4 h-4 text-primary" />
                  Contacts ({customer.contacts.length})
                </h2>
                {hasPermission("crm.write") && (
                  <button
                    type="button"
                    onClick={() => setShowContactForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Ajouter un contact
                  </button>
                )}
              </div>

              {showContactForm && (
                <form onSubmit={handleAddContact} className="p-4 rounded-xl bg-secondary/40 border border-border space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      required
                      value={cFirst}
                      onChange={(e) => setCFirst(e.target.value)}
                      placeholder="Prénom *"
                      className="px-3 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    />
                    <input
                      required
                      value={cLast}
                      onChange={(e) => setCLast(e.target.value)}
                      placeholder="Nom *"
                      className="px-3 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    />
                    <select
                      value={cRole}
                      onChange={(e) => setCRole(e.target.value as CrmContactRole)}
                      className="px-3 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    >
                      {(["Manager", "Accountant", "Technical", "Commercial", "Operations", "Other"] as CrmContactRole[]).map((r) => (
                        <option key={r} value={r}>{CRM_LABELS[r]}</option>
                      ))}
                    </select>
                    <input
                      value={cJob}
                      onChange={(e) => setCJob(e.target.value)}
                      placeholder="Fonction exacte (ex: DAF)"
                      className="px-3 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    />
                    <input
                      value={cPhone}
                      onChange={(e) => setCPhone(e.target.value)}
                      placeholder="Téléphone"
                      className="px-3 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    />
                    <input
                      type="email"
                      value={cEmail}
                      onChange={(e) => setCEmail(e.target.value)}
                      placeholder="Email"
                      className="px-3 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cPrimary}
                        onChange={(e) => setCPrimary(e.target.checked)}
                      />
                      Contact principal
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowContactForm(false)}
                        className="px-3 py-1 text-xs rounded-lg border border-border cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1 text-xs font-medium rounded-lg bg-primary text-primary-foreground cursor-pointer"
                      >
                        Ajouter
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {customer.contacts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun interlocuteur enregistré.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {customer.contacts.map((ct) => (
                    <div key={ct.id} className="p-3.5 rounded-xl border border-border bg-background/60 flex flex-col justify-between gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                            {ct.fullName}
                            {ct.isPrimary && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/15 text-primary font-mono">
                                Principal
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {CRM_LABELS[ct.role] ?? ct.role}
                            {ct.jobTitle ? ` · ${ct.jobTitle}` : ""}
                          </div>
                        </div>
                        {hasPermission("crm.write") && (
                          <button
                            type="button"
                            onClick={() => handleDeleteContact(ct.id)}
                            className="p-1 text-muted-foreground hover:text-rose-500 cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="space-y-1 text-xs text-muted-foreground">
                        {ct.phone && (
                          <div className="flex items-center gap-1.5 font-mono">
                            <Phone className="w-3 h-3" /> {ct.phone}
                          </div>
                        )}
                        {ct.email && (
                          <div className="flex items-center gap-1.5 truncate">
                            <Mail className="w-3 h-3 shrink-0" /> {ct.email}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Multi-Channels (Phones/Emails) & Linked Élancé Tenant */}
          <div className="lg:col-span-5 space-y-6">
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-foreground">
                Téléphones &amp; Emails ({customer.channels.length})
              </h2>

              <div className="space-y-2">
                {customer.channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-border bg-background/60 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ch.channelType === "Email" ? (
                        <Mail className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      ) : (
                        <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-mono text-foreground truncate">{ch.value}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {ch.channelType} {ch.label ? `· ${ch.label}` : ""}
                        </div>
                      </div>
                    </div>
                    {hasPermission("crm.write") && (
                      <button
                        type="button"
                        onClick={() => handleDeleteChannel(ch.id)}
                        className="p-1 text-muted-foreground hover:text-rose-500 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {hasPermission("crm.write") && (
                <form onSubmit={handleAddChannel} className="pt-3 border-t border-border space-y-2">
                  <div className="grid grid-cols-12 gap-2">
                    <select
                      value={newChannelType}
                      onChange={(e) => setNewChannelType(e.target.value as CrmChannelType)}
                      className="col-span-4 px-2 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    >
                      <option value="Phone">Téléphone</option>
                      <option value="Mobile">Mobile</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Email">Email</option>
                    </select>
                    <input
                      value={newChannelValue}
                      onChange={(e) => setNewChannelValue(e.target.value)}
                      placeholder={newChannelType === "Email" ? "email@..." : "+216 ..."}
                      className="col-span-8 px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newChannelLabel}
                      onChange={(e) => setNewChannelLabel(e.target.value)}
                      placeholder="Libellé (Direction, Compta...)"
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ajouter
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Linked Élancé Tenant Card */}
            <div className="glass-panel rounded-2xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Tenant Élancé associé
              </h2>
              {customer.enterprise ? (
                <div className="space-y-3 text-sm">
                  <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-1.5">
                    <div className="font-semibold text-foreground">{customer.enterprise.name}</div>
                    <div className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
                      https://{customer.enterprise.slug}.acya.site
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-emerald-500/20">
                      <span>Plan : <strong>{customer.enterprise.plan}</strong></span>
                      <span>Prix : <strong>{formatCurrency(customer.enterprise.planPrice)}</strong></span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Statut : <strong>{customer.enterprise.status}</strong></span>
                      <span>Quota : <strong>{customer.enterprise.maxConnectedUsers} utilisateurs</strong></span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href="/enterprises"
                      className="flex-1 text-center py-2 text-xs font-medium rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    >
                      Gérer le tenant
                    </Link>
                    <Link
                      href="/billing"
                      className="flex-1 text-center py-2 text-xs font-medium rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    >
                      Voir facturation
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground space-y-3">
                  <p>
                    Cette entreprise n&apos;est pas encore associée à un tenant Élancé. Vous pouvez la gérer comme prospect puis la convertir.
                  </p>
                  {hasPermission("crm.convert") && (
                    <button
                      type="button"
                      onClick={openLinkModal}
                      className="w-full py-2 text-xs font-medium rounded-xl bg-primary text-primary-foreground hover:opacity-90 cursor-pointer"
                    >
                      Associer à un tenant Élancé
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: UNIFIED TIMELINE */}
      {activeTab === "timeline" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {hasPermission("crm.write") && (
            <div className="lg:col-span-4 glass-panel rounded-2xl p-6 h-fit">
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2 mb-4">
                <MessageSquarePlus className="w-4 h-4 text-primary" />
                Consigner une interaction
              </h2>
              <form onSubmit={handleAddInteraction} className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Type</label>
                  <select
                    value={iType}
                    onChange={(e) => setIType(e.target.value as CrmInteractionType)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="Call">Appel téléphonique</option>
                    <option value="Meeting">Réunion / Démo</option>
                    <option value="Note">Note interne</option>
                    <option value="Email">Échange email</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Objet *</label>
                  <input
                    required
                    value={iSubject}
                    onChange={(e) => setISubject(e.target.value)}
                    placeholder="Ex: Appel découverte besoins stock bois"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Compte-rendu</label>
                  <textarea
                    rows={4}
                    value={iContent}
                    onChange={(e) => setIContent(e.target.value)}
                    placeholder="Points abordés, décisions, prochaines étapes..."
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 text-sm font-medium rounded-xl bg-primary text-primary-foreground hover:opacity-90 cursor-pointer"
                >
                  Enregistrer dans l&apos;historique
                </button>
              </form>
            </div>
          )}

          <div className="lg:col-span-8 glass-panel rounded-2xl p-6">
            <h2 className="text-base font-semibold text-foreground mb-4">
              Historique relationnel unifié
            </h2>
            {timeline.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                Aucun événement enregistré pour le moment.
              </p>
            ) : (
              <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
                {timeline.map((ev, idx) => (
                  <div key={idx} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1.5 w-3 h-3 rounded-full border-2 border-card ${
                        ev.source === "SupportTicket"
                          ? "bg-amber-500"
                          : ev.source === "Activity"
                            ? "bg-emerald-500"
                            : ev.source === "AuditLog"
                              ? "bg-slate-400"
                              : "bg-blue-500"
                      }`}
                    />
                    <div className="p-3.5 rounded-xl border border-border bg-background/60">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-secondary text-muted-foreground">
                            {ev.source === "SupportTicket"
                              ? `Ticket ${ev.reference ?? ""}`
                              : CRM_LABELS[ev.eventType] ?? ev.eventType}
                          </span>
                          <span className="font-semibold text-sm text-foreground">{ev.title}</span>
                          {ev.status && <CrmStatusBadge value={ev.status} />}
                        </div>
                        <span className="text-xs font-mono text-muted-foreground">
                          {formatDateTime(ev.timestamp)}
                        </span>
                      </div>
                      {ev.description && (
                        <p className="text-xs text-muted-foreground mt-2 whitespace-pre-wrap">
                          {ev.description}
                        </p>
                      )}
                      {ev.actor && (
                        <div className="text-[11px] text-muted-foreground mt-2">Par {ev.actor}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: OPPORTUNITIES */}
      {activeTab === "opportunities" && (
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Opportunités commerciales</h2>
            {hasPermission("crm.pipeline") && (
              <button
                type="button"
                onClick={() => setShowOppModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-xl bg-primary text-primary-foreground cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Nouvelle opportunité
              </button>
            )}
          </div>
          {customer.opportunities.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Aucune opportunité.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customer.opportunities.map((opp) => (
                <div key={opp.id} className="p-4 rounded-xl border border-border bg-background/60 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-foreground">{opp.title}</span>
                    <CrmStatusBadge value={opp.stage} />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-muted-foreground">
                    <span className="text-base font-bold text-foreground">
                      {formatCurrency(opp.expectedRevenue)}
                    </span>
                    <span>Probabilité : {opp.probability}%</span>
                  </div>
                  {opp.expectedCloseDate && (
                    <div className="text-xs text-muted-foreground">
                      Clôture estimée : {formatDate(opp.expectedCloseDate)}
                    </div>
                  )}
                  {opp.notes && <p className="text-xs text-muted-foreground">{opp.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: ACTIVITIES */}
      {activeTab === "activities" && (
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Activités &amp; Relances</h2>
            {hasPermission("crm.write") && (
              <button
                type="button"
                onClick={() => setShowActModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-xl bg-primary text-primary-foreground cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Planifier
              </button>
            )}
          </div>
          {customer.activities.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Aucune activité planifiée.</p>
          ) : (
            <div className="space-y-3">
              {customer.activities.map((act) => (
                <div
                  key={act.id}
                  className="p-4 rounded-xl border border-border bg-background/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CrmStatusBadge value={act.status} />
                      <CrmStatusBadge value={act.priority} />
                      <span className="text-xs font-mono text-muted-foreground">
                        {CRM_LABELS[act.type] ?? act.type}
                      </span>
                      <span className="font-semibold text-sm text-foreground">{act.title}</span>
                      {act.isOverdue && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400">
                          EN RETARD
                        </span>
                      )}
                    </div>
                    {act.description && <p className="text-xs text-muted-foreground">{act.description}</p>}
                    <div className="text-xs text-muted-foreground font-mono">
                      Échéance : {formatDateTime(act.dueDate)}
                      {act.assignedToName ? ` · Assigné à ${act.assignedToName}` : ""}
                    </div>
                  </div>
                  {act.status === "Pending" && hasPermission("crm.write") && (
                    <button
                      type="button"
                      onClick={() => handleCompleteActivity(act.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Terminer
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: SUPPORT TICKETS (Reusing existing Support Tickets API) */}
      {activeTab === "tickets" && (
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-foreground">Tickets Support Élancé</h2>
              <p className="text-xs text-muted-foreground">
                Intégration directe avec le module Support Tickets existant
              </p>
            </div>
            <Link href="/support-tickets" className="text-xs font-medium text-primary hover:underline">
              Ouvrir la console Support →
            </Link>
          </div>
          {!customer.enterprise ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              Associez cette fiche à un tenant Élancé pour afficher ses tickets support.
            </p>
          ) : tickets.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              Aucun ticket support pour le tenant {customer.enterprise.slug}.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {tickets.map((tk) => (
                <div key={tk.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {tk.ticketReference}
                      </span>
                      <span className="font-medium text-sm text-foreground">{tk.subject}</span>
                      <CrmStatusBadge value={tk.status} />
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {tk.category} · Priorité : {tk.priority} · Demandeur : {tk.userFullName}
                    </div>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground">
                    {formatDateTime(tk.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Create Opportunity */}
      {showOppModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h3 className="font-semibold text-foreground">Nouvelle opportunité</h3>
              <button type="button" onClick={() => setShowOppModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleCreateOpp} className="p-6 space-y-4">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Titre *</label>
                <input
                  required
                  value={oTitle}
                  onChange={(e) => setOTitle(e.target.value)}
                  placeholder="Ex: Abonnement Élancé Pro + Module Production"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Étape</label>
                  <select
                    value={oStage}
                    onChange={(e) => setOStage(e.target.value as CrmOpportunityStage)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    {(["NewLead", "Qualified", "DemoScheduled", "ProposalSent", "Negotiation", "Won", "Lost"] as CrmOpportunityStage[]).map((st) => (
                      <option key={st} value={st}>{CRM_LABELS[st]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Revenu estimé (TND)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={oRevenue}
                    onChange={(e) => setORevenue(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Probabilité (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={oProb}
                    onChange={(e) => setOProb(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Date clôture estimée</label>
                  <input
                    type="date"
                    value={oCloseDate}
                    onChange={(e) => setOCloseDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Notes</label>
                <textarea
                  rows={3}
                  value={oNotes}
                  onChange={(e) => setONotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowOppModal(false)} className="px-4 py-2 text-sm rounded-xl border border-border cursor-pointer">
                  Annuler
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-xl bg-primary text-primary-foreground cursor-pointer">
                  Créer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create Activity */}
      {showActModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h3 className="font-semibold text-foreground">Planifier une activité / relance</h3>
              <button type="button" onClick={() => setShowActModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleCreateActivity} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Type</label>
                  <select
                    value={aType}
                    onChange={(e) => setAType(e.target.value as CrmActivityType)}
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
                    value={aPriority}
                    onChange={(e) => setAPriority(e.target.value as CrmActivityPriority)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="Low">Basse</option>
                    <option value="Medium">Moyenne</option>
                    <option value="High">Haute</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Titre *</label>
                <input
                  required
                  value={aTitle}
                  onChange={(e) => setATitle(e.target.value)}
                  placeholder="Ex: Relance suite envoi devis"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Date &amp; heure *</label>
                  <input
                    required
                    type="datetime-local"
                    value={aDue}
                    onChange={(e) => setADue(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Assigné à</label>
                  <select
                    value={aAssignee}
                    onChange={(e) => setAAssignee(e.target.value)}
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
                <label className="text-xs text-muted-foreground block mb-1">Description</label>
                <textarea
                  rows={3}
                  value={aDesc}
                  onChange={(e) => setADesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowActModal(false)} className="px-4 py-2 text-sm rounded-xl border border-border cursor-pointer">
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

      {/* MODAL: Link / Convert Prospect to Élancé Tenant */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h3 className="font-semibold text-foreground">Associer un tenant Élancé</h3>
              <button type="button" onClick={() => setShowLinkModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleLinkTenant} className="p-6 space-y-4">
              <p className="text-xs text-muted-foreground">
                Sélectionnez un tenant existant de la plateforme Élancé pour convertir ce prospect en client actif et synchroniser ses tickets support et sa facturation.
              </p>
              <select
                required
                value={selectedEnterpriseId}
                onChange={(e) => setSelectedEnterpriseId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl bg-background border border-border text-foreground"
              >
                <option value="">Choisir un tenant...</option>
                {enterprises.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.name} ({ent.slug} · {ent.plan})
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowLinkModal(false)} className="px-4 py-2 text-sm rounded-xl border border-border cursor-pointer">
                  Annuler
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-medium rounded-xl bg-primary text-primary-foreground cursor-pointer">
                  Confirmer la conversion
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
