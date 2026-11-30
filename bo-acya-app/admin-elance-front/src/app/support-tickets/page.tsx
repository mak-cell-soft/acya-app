"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import {
  Ticket,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  XCircle,
  Eye,
  Loader2,
  X,
  Building2,
  FileText,
  Paperclip,
  Terminal,
  User,
  Mail,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Copy,
  Check,
  Flame,
  ShieldAlert,
  Sparkles,
  Hourglass,
  CheckCheck,
  Activity
} from "lucide-react";
import { apiFetch } from "@/lib/apiClient";
import { useI18n } from "@/i18n/I18nProvider";

interface SupportTicketItem {
  id: number;
  ticketReference: string;
  tenantSlug: string;
  tenantName: string;
  userId: number;
  userFullName: string;
  userEmail: string;
  category: string;
  subcategory: string;
  priority: string;
  status: string;
  subject: string;
  hasAttachment: boolean;
  attachmentFileName: string | null;
  attachmentSizeBytes: number | null;
  emailStatus: number;
  emailStatusText: string;
  createdAt: string;
  updatedAt: string;
}

interface SupportTicketDetail extends SupportTicketItem {
  enterpriseName: string;
  description: string;
  currentRoute: string | null;
  appVersion: string | null;
  contextData: string | null;
  attachmentContentType: string | null;
  emailError: string | null;
}

interface EnterpriseOption {
  id: number;
  slug: string;
  name: string;
}

export default function SupportTicketsPage() {
  const { t, formatDateTime, formatFileSize, formatNumber } = useI18n();
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filter States
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTenant, setSelectedTenant] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [selectedPriority, setSelectedPriority] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");

  // Enterprise options for tenant dropdown
  const [enterprises, setEnterprises] = useState<EnterpriseOption[]>([]);

  // Detail Modal / Drawer State
  const [selectedTicket, setSelectedTicket] = useState<SupportTicketDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [copiedRef, setCopiedRef] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusUpdatingValue, setStatusUpdatingValue] = useState<string>("");
  const [statusFeedback, setStatusFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Fetch Enterprise List for tenant filter
  useEffect(() => {
    const loadEnterprises = async () => {
      try {
        const res = await apiFetch("admin/enterprise");
        if (res.ok) {
          const data = await res.json();
          setEnterprises(Array.isArray(data) ? data : data.items || []);
        }
      } catch (e) {
        console.warn("Failed to load enterprises for filter dropdown", e);
      }
    };
    void loadEnterprises();
  }, []);

  // Fetch Tickets List
  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", page.toString());
      params.set("pageSize", pageSize.toString());

      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      if (selectedTenant) params.set("tenantSlug", selectedTenant);
      if (selectedStatus) params.set("status", selectedStatus);
      if (selectedPriority) params.set("priority", selectedPriority);
      if (selectedCategory) params.set("category", selectedCategory);
      if (createdFrom) params.set("createdFrom", new Date(createdFrom).toISOString());
      if (createdTo) {
        const toDate = new Date(createdTo);
        toDate.setUTCHours(23, 59, 59, 999);
        params.set("createdTo", toDate.toISOString());
      }

      const res = await apiFetch(`admin/support-tickets?${params.toString()}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || t("supportTickets.fetchError"));
      }

      const data = await res.json();
      setTickets(data.items || []);
      setTotalCount(data.totalCount || 0);
      setTotalPages(data.totalPages || 1);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("supportTickets.loadError"));
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchTerm, selectedTenant, selectedStatus, selectedPriority, selectedCategory, createdFrom, createdTo, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchTickets();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchTickets]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearchTerm(searchInput);
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSearchTerm("");
    setSelectedTenant("");
    setSelectedStatus("");
    setSelectedPriority("");
    setSelectedCategory("");
    setCreatedFrom("");
    setCreatedTo("");
    setPage(1);
  };

  const handleViewDetails = async (tenantSlug: string, ticketId: number) => {
    setLoadingDetail(true);
    setStatusFeedback(null);
    try {
      const res = await apiFetch(`admin/support-tickets/${encodeURIComponent(tenantSlug)}/${ticketId}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || t("supportTickets.detailLoadError"));
      }
      const data = await res.json();
      setSelectedTicket(data);
      setStatusUpdatingValue(data.status || "New");
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : t("supportTickets.detailAlertError"));
    } finally {
      setLoadingDetail(false);
    }
  };

  const getStatusLabel = (status: string) => {
    switch ((status || "").toLowerCase()) {
      case "new":
      case "nouveau":
        return t("statuses.new");
      case "inprogress":
      case "en cours":
        return t("statuses.inProgress");
      case "waitingforcustomer":
      case "attente client":
        return t("statuses.waitingCustomer");
      case "resolved":
      case "résolu":
      case "resolu":
        return t("statuses.resolved");
      case "closed":
      case "fermé":
      case "ferme":
        return t("statuses.closed");
      default:
        return status || t("statuses.new");
    }
  };

  const getCategoryLabel = (category: string) => {
    switch ((category || "").toLowerCase()) {
      case "technique":
      case "technical":
        return t("supportTickets.catTechnical");
      case "comptabilité":
      case "comptabilite":
      case "accounting":
        return t("supportTickets.catAccounting");
      case "commercial":
        return t("supportTickets.catCommercial");
      case "autre":
      case "other":
        return t("supportTickets.catOther");
      default:
        return category;
    }
  };

  const handleUpdateStatus = async (tenantSlug: string, ticketId: number, newStatus: string) => {
    if (!newStatus || isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    setStatusFeedback(null);
    try {
      const res = await apiFetch(`admin/support-tickets/${encodeURIComponent(tenantSlug)}/${ticketId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || t("supportTickets.statusUpdateError"));
      }

      const data = await res.json();
      const updatedStatus = data.status || newStatus;
      const updatedAt = data.updatedAt || new Date().toISOString();

      setSelectedTicket((prev) =>
        prev
          ? {
              ...prev,
              status: updatedStatus,
              updatedAt,
            }
          : null
      );

      setTickets((prevList) =>
        prevList.map((item) =>
          item.tenantSlug === tenantSlug && item.id === ticketId
            ? { ...item, status: updatedStatus, updatedAt }
            : item
        )
      );

      setStatusUpdatingValue(updatedStatus);
      setStatusFeedback({
        type: "success",
        message: t("supportTickets.statusUpdateSuccess", { status: getStatusLabel(updatedStatus) }),
      });

      setTimeout(() => {
        setStatusFeedback((curr) => (curr?.type === "success" ? null : curr));
      }, 4000);
    } catch (err: unknown) {
      setStatusFeedback({
        type: "error",
        message: err instanceof Error ? err.message : t("supportTickets.statusUpdateFallback"),
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedRef(text);
    setTimeout(() => setCopiedRef(null), 2000);
  };

  const formatTicketDate = (dateStr: string) => {
    return formatDateTime(dateStr, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };

  const getStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    switch (s) {
      case "new":
      case "nouveau":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20 shadow-[0_0_10px_rgba(56,189,248,0.1)]">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" /> {t("statuses.new")}
          </span>
        );
      case "inprogress":
      case "en cours":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 shadow-[0_0_10px_rgba(245,158,11,0.1)]">
            <Clock className="w-3.5 h-3.5 text-amber-400" /> {t("statuses.inProgress")}
          </span>
        );
      case "waitingforcustomer":
      case "attente client":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20 shadow-[0_0_10px_rgba(168,85,247,0.1)]">
            <Hourglass className="w-3.5 h-3.5 text-purple-400" /> {t("statuses.waitingCustomer")}
          </span>
        );
      case "resolved":
      case "résolu":
      case "resolu":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.1)]">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> {t("statuses.resolved")}
          </span>
        );
      case "closed":
      case "fermé":
      case "ferme":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-500/10 text-slate-300 border border-slate-500/20">
            <CheckCheck className="w-3.5 h-3.5 text-slate-400" /> {t("statuses.closed")}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-secondary text-muted-foreground border border-border">
            {status || t("statuses.undefinedStatus")}
          </span>
        );
    }
  };

  const getPriorityBadge = (priority: string) => {
    const p = (priority || "").toLowerCase();
    if (p.includes("critique") || p.includes("critical")) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20 shadow-[0_0_10px_rgba(244,63,94,0.1)]">
          <Flame className="w-3.5 h-3.5 text-rose-400" /> {t("statuses.critical")}
        </span>
      );
    }
    if (p.includes("élevée") || p.includes("elevee") || p.includes("high")) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> {t("statuses.high")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
        {t("statuses.normal")}
      </span>
    );
  };

  const getEmailStatusBadge = (status: number) => {
    switch (status) {
      case 1:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" title={t("supportTickets.emailSentTooltip")}>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> {t("statuses.sent")}
          </span>
        );
      case 2:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20" title={t("supportTickets.emailFailedTooltip")}>
            <XCircle className="w-3.5 h-3.5 text-rose-400" /> {t("statuses.failed")}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20" title={t("supportTickets.emailPendingTooltip")}>
            <Clock className="w-3.5 h-3.5 text-amber-400" /> {t("statuses.pending")}
          </span>
        );
    }
  };

  const priorityCounts = useMemo(() => {
    return {
      critique: tickets.filter((item) => {
        const p = (item.priority || "").toLowerCase();
        return p.includes("critique") || p.includes("critical");
      }).length,
      elevee: tickets.filter((item) => {
        const p = (item.priority || "").toLowerCase();
        return p.includes("élevée") || p.includes("elevee") || p.includes("high");
      }).length,
      normale: tickets.filter((item) => {
        const p = (item.priority || "").toLowerCase();
        return p.includes("normale") || p.includes("normal");
      }).length,
    };
  }, [tickets]);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-xl border border-primary/20 text-primary">
              <Ticket className="w-7 h-7" />
            </div>
            {t("supportTickets.title")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t("supportTickets.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchTickets()}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-secondary/80 hover:bg-secondary text-foreground text-sm font-medium rounded-lg border border-border transition-all hover:scale-[1.02] cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
          {t("common.refresh")}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border p-4.5 rounded-xl flex items-center justify-between shadow-sm">
          <div>
            <p className="text-xs text-muted-foreground font-mono uppercase font-semibold">{t("supportTickets.totalRequests")}</p>
            <h3 className="text-2xl font-bold text-white mt-1 font-mono">{formatNumber(totalCount)}</h3>
          </div>
          <div className="p-3 bg-primary/10 rounded-lg text-primary border border-primary/20">
            <Ticket className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card border border-border p-4.5 rounded-xl flex items-center justify-between shadow-sm">
          <div>
            <p className="text-xs text-muted-foreground font-mono uppercase font-semibold">{t("supportTickets.criticalPriority")}</p>
            <h3 className="text-2xl font-bold text-rose-400 mt-1 font-mono">
              {formatNumber(priorityCounts.critique)}
            </h3>
          </div>
          <div className="p-3 bg-rose-500/10 rounded-lg text-rose-400 border border-rose-500/20">
            <Flame className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card border border-border p-4.5 rounded-xl flex items-center justify-between shadow-sm">
          <div>
            <p className="text-xs text-muted-foreground font-mono uppercase font-semibold">{t("supportTickets.highPriority")}</p>
            <h3 className="text-2xl font-bold text-amber-400 mt-1 font-mono">
              {formatNumber(priorityCounts.elevee)}
            </h3>
          </div>
          <div className="p-3 bg-amber-500/10 rounded-lg text-amber-400 border border-amber-500/20">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card border border-border p-4.5 rounded-xl flex items-center justify-between shadow-sm">
          <div>
            <p className="text-xs text-muted-foreground font-mono uppercase font-semibold">{t("supportTickets.normalPriority")}</p>
            <h3 className="text-2xl font-bold text-blue-400 mt-1 font-mono">
              {formatNumber(priorityCounts.normale)}
            </h3>
          </div>
          <div className="p-3 bg-blue-500/10 rounded-lg text-blue-400 border border-blue-500/20">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-card border border-border rounded-xl p-4.5 space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder={t("supportTickets.searchPlaceholder")}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-secondary/50 border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-primary text-primary-foreground font-medium text-sm rounded-lg hover:bg-primary/90 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <Search className="w-4 h-4" />
            {t("common.search")}
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-border/50">
          {/* Tenant Select */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{t("supportTickets.tenantLabel")}</label>
            <select
              value={selectedTenant}
              onChange={(e) => {
                setSelectedTenant(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-1.5 bg-secondary/50 border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">{t("supportTickets.allTenants")}</option>
              {enterprises.map((ent) => (
                <option key={ent.id} value={ent.slug}>
                  {ent.name} ({ent.slug})
                </option>
              ))}
            </select>
          </div>

          {/* Status Select */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{t("supportTickets.statusLabel")}</label>
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-1.5 bg-secondary/50 border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">{t("supportTickets.allStatuses")}</option>
              <option value="New">{t("statuses.new")}</option>
              <option value="InProgress">{t("statuses.inProgress")}</option>
              <option value="WaitingForCustomer">{t("statuses.waitingCustomer")}</option>
              <option value="Resolved">{t("statuses.resolved")}</option>
              <option value="Closed">{t("statuses.closed")}</option>
            </select>
          </div>

          {/* Priority Select */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{t("supportTickets.priorityLabel")}</label>
            <select
              value={selectedPriority}
              onChange={(e) => {
                setSelectedPriority(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-1.5 bg-secondary/50 border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">{t("supportTickets.allPriorities")}</option>
              <option value="Critique">{t("statuses.critical")}</option>
              <option value="Élevée">{t("statuses.high")}</option>
              <option value="Normale">{t("statuses.normal")}</option>
            </select>
          </div>

          {/* Category Select */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{t("supportTickets.categoryLabel")}</label>
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-1.5 bg-secondary/50 border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">{t("supportTickets.allCategories")}</option>
              <option value="Technique">{t("supportTickets.catTechnical")}</option>
              <option value="Comptabilité">{t("supportTickets.catAccounting")}</option>
              <option value="Commercial">{t("supportTickets.catCommercial")}</option>
              <option value="Autre">{t("supportTickets.catOther")}</option>
            </select>
          </div>

          {/* Created From */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">{t("supportTickets.fromDateLabel")}</label>
            <input
              type="date"
              value={createdFrom}
              onChange={(e) => {
                setCreatedFrom(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-1.5 bg-secondary/50 border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Created To & Reset */}
          <div className="space-y-1 flex flex-col justify-between">
            <label className="text-xs font-medium text-muted-foreground">{t("supportTickets.toDateLabel")}</label>
            <div className="flex gap-2">
              <input
                type="date"
                value={createdTo}
                onChange={(e) => {
                  setCreatedTo(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-1.5 bg-secondary/50 border border-border rounded-lg text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <button
                type="button"
                onClick={handleResetFilters}
                title={t("supportTickets.resetFiltersTooltip")}
                aria-label={t("supportTickets.resetFiltersTooltip")}
                className="p-1.5 bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground border border-border rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <XCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchTickets()}
            className="px-3 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-md text-xs font-medium cursor-pointer"
          >
            {t("common.retry")}
          </button>
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/40 border-b border-border text-xs uppercase text-muted-foreground font-mono">
              <tr>
                <th className="py-3 px-4 font-semibold">{t("supportTickets.colReference")}</th>
                <th className="py-3 px-4 font-semibold">{t("supportTickets.colTenant")}</th>
                <th className="py-3 px-4 font-semibold">{t("supportTickets.colSubjectCategory")}</th>
                <th className="py-3 px-4 font-semibold">{t("supportTickets.colStatus")}</th>
                <th className="py-3 px-4 font-semibold">{t("supportTickets.colPriority")}</th>
                <th className="py-3 px-4 font-semibold">{t("supportTickets.colRequester")}</th>
                <th className="py-3 px-4 font-semibold">{t("supportTickets.colDate")}</th>
                <th className="py-3 px-4 font-semibold">{t("supportTickets.colEmailNotif")}</th>
                <th className="py-3 px-4 font-semibold text-right">{t("supportTickets.colActions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading && tickets.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-muted-foreground">
                    <Loader2 className="w-7 h-7 animate-spin mx-auto text-primary mb-3" />
                    {t("supportTickets.loading")}
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-muted-foreground">
                    <Ticket className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
                    <p className="font-medium text-foreground">{t("supportTickets.emptyTitle")}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {t("supportTickets.emptySubtitle")}
                    </p>
                  </td>
                </tr>
              ) : (
                tickets.map((ticket) => (
                  <tr
                    key={`${ticket.tenantSlug}-${ticket.id}`}
                    className="hover:bg-secondary/30 transition-colors group"
                  >
                    {/* Reference */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
                          {ticket.ticketReference}
                        </span>
                        {ticket.hasAttachment && (
                          <span title={t("supportTickets.attachmentTooltip", { name: ticket.attachmentFileName || "" })}>
                            <Paperclip className="w-3.5 h-3.5 text-muted-foreground" />
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Tenant */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground text-xs leading-tight">
                          {ticket.tenantName}
                        </span>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {ticket.tenantSlug}
                        </span>
                      </div>
                    </td>

                    {/* Subject & Category */}
                    <td className="py-3.5 px-4 max-w-[280px]">
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground truncate" title={ticket.subject}>
                          {ticket.subject}
                        </span>
                        <span className="text-xs text-muted-foreground truncate">
                          {getCategoryLabel(ticket.category)} {ticket.subcategory ? `• ${ticket.subcategory}` : ""}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getStatusBadge(ticket.status || "New")}
                    </td>

                    {/* Priority */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getPriorityBadge(ticket.priority)}
                    </td>

                    {/* Submitter */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col text-xs">
                        <span className="font-medium text-foreground">{ticket.userFullName || t("supportTickets.defaultUser")}</span>
                        <span className="text-[11px] text-muted-foreground font-mono truncate max-w-[150px]">
                          {ticket.userEmail}
                        </span>
                      </div>
                    </td>

                    {/* Date */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-muted-foreground font-mono">
                      {formatTicketDate(ticket.createdAt)}
                    </td>

                    {/* Email Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getEmailStatusBadge(ticket.emailStatus)}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleViewDetails(ticket.tenantSlug, ticket.id)}
                        disabled={loadingDetail}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-secondary/80 hover:bg-secondary text-foreground hover:text-primary border border-border transition-all cursor-pointer"
                        title={t("supportTickets.viewTicketTooltip")}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {t("common.details")}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="py-3 px-4 bg-secondary/20 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {t("supportTickets.showingCount", {
              shown: formatNumber(tickets.length),
              total: formatNumber(totalCount),
            })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="p-1.5 rounded-lg border border-border bg-card hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title={t("supportTickets.previousPage")}
              aria-label={t("supportTickets.previousPage")}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono font-medium text-foreground px-1">
              {t("supportTickets.pageOf", {
                page: formatNumber(page),
                totalPages: formatNumber(totalPages || 1),
              })}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="p-1.5 rounded-lg border border-border bg-card hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title={t("supportTickets.nextPage")}
              aria-label={t("supportTickets.nextPage")}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Ticket Detail Drawer Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="w-full max-w-2xl h-full bg-card border-l border-border flex flex-col shadow-2xl animate-in slide-in-from-right duration-300"
            role="dialog"
            aria-modal="true"
          >
            {/* Drawer Header */}
            <div className="p-5 border-b border-border flex items-start justify-between bg-secondary/30">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-sm font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded border border-primary/20 flex items-center gap-1.5">
                    {selectedTicket.ticketReference}
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedTicket.ticketReference)}
                      title={t("supportTickets.copyReference")}
                      className="text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {copiedRef === selectedTicket.ticketReference ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </span>
                  {getStatusBadge(selectedTicket.status || "New")}
                  {getPriorityBadge(selectedTicket.priority)}
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-secondary text-foreground border border-border">
                    {getCategoryLabel(selectedTicket.category)}
                  </span>
                  {getEmailStatusBadge(selectedTicket.emailStatus)}
                </div>
                <h2 className="text-xl font-bold text-white leading-snug pt-1">
                  {selectedTicket.subject}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title={t("common.close")}
                aria-label={t("common.close")}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Status Management Section */}
              <div className="bg-secondary/30 border border-border rounded-xl p-4.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase font-semibold text-muted-foreground">
                    <Activity className="w-4 h-4 text-primary" />
                    {t("supportTickets.ticketStatusTitle")}
                  </div>
                  {getStatusBadge(selectedTicket.status || "New")}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                  <div className="relative flex-1">
                    <select
                      value={statusUpdatingValue || selectedTicket.status || "New"}
                      onChange={(e) => setStatusUpdatingValue(e.target.value)}
                      disabled={isUpdatingStatus}
                      className="w-full px-3.5 py-2 bg-secondary/70 border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer disabled:opacity-50"
                    >
                      <option value="New">{t("statuses.new")}</option>
                      <option value="InProgress">{t("statuses.inProgress")}</option>
                      <option value="WaitingForCustomer">{t("statuses.waitingCustomer")}</option>
                      <option value="Resolved">{t("statuses.resolved")}</option>
                      <option value="Closed">{t("statuses.closed")}</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleUpdateStatus(selectedTicket.tenantSlug, selectedTicket.id, statusUpdatingValue || selectedTicket.status || "New")}
                    disabled={isUpdatingStatus || !statusUpdatingValue || statusUpdatingValue === selectedTicket.status}
                    className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2 shrink-0 shadow-sm"
                  >
                    {isUpdatingStatus ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {t("supportTickets.updating")}
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        {t("supportTickets.updateButton")}
                      </>
                    )}
                  </button>
                </div>

                {statusFeedback && (
                  <div
                    className={`p-2.5 rounded-lg text-xs font-medium flex items-center gap-2 animate-in fade-in duration-200 ${
                      statusFeedback.type === "success"
                        ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
                        : "bg-rose-500/10 border border-rose-500/20 text-rose-400"
                    }`}
                  >
                    {statusFeedback.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    )}
                    <span>{statusFeedback.message}</span>
                  </div>
                )}
              </div>

              {/* Tenant & Submitter Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-secondary/30 border border-border rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase font-semibold text-muted-foreground">
                    <Building2 className="w-4 h-4 text-primary" />
                    {t("supportTickets.tenantLabel")}
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">{selectedTicket.tenantName}</p>
                    <p className="text-xs text-muted-foreground font-mono">{t("supportTickets.slugPrefix", { slug: selectedTicket.tenantSlug })}</p>
                    {selectedTicket.enterpriseName && selectedTicket.enterpriseName !== selectedTicket.tenantName && (
                      <p className="text-xs text-muted-foreground">{t("supportTickets.companyNamePrefix", { name: selectedTicket.enterpriseName })}</p>
                    )}
                  </div>
                </div>

                <div className="bg-secondary/30 border border-border rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase font-semibold text-muted-foreground">
                    <User className="w-4 h-4 text-primary" />
                    {t("supportTickets.requesterTitle")}
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">{selectedTicket.userFullName}</p>
                    <p className="text-xs text-muted-foreground font-mono flex items-center gap-1">
                      <Mail className="w-3 h-3 text-muted-foreground" />
                      {selectedTicket.userEmail}
                    </p>
                    <p className="text-xs text-muted-foreground font-mono">{t("supportTickets.userIdPrefix", { id: selectedTicket.userId })}</p>
                  </div>
                </div>
              </div>

              {/* Description Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono uppercase font-semibold text-muted-foreground">
                  <FileText className="w-4 h-4 text-primary" />
                  {t("supportTickets.descriptionTitle")}
                </div>
                <div className="p-4 bg-secondary/40 border border-border rounded-xl text-sm text-foreground whitespace-pre-wrap leading-relaxed font-sans">
                  {selectedTicket.description}
                </div>
              </div>

              {/* Attachment Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono uppercase font-semibold text-muted-foreground">
                  <Paperclip className="w-4 h-4 text-primary" />
                  {t("supportTickets.attachmentTitle")}
                </div>
                {selectedTicket.hasAttachment ? (
                  <div className="p-4 bg-secondary/30 border border-border rounded-xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2.5 bg-primary/10 rounded-lg text-primary border border-primary/20 shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{selectedTicket.attachmentFileName}</p>
                        <p className="text-xs text-muted-foreground font-mono">
                          {selectedTicket.attachmentContentType || t("supportTickets.unknownFormat")} • {formatFileSize(selectedTicket.attachmentSizeBytes)}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground font-mono bg-secondary px-2.5 py-1 rounded border border-border shrink-0">
                      {t("supportTickets.secureServerStorage")}
                    </span>
                  </div>
                ) : (
                  <div className="p-4 bg-secondary/20 border border-border/60 rounded-xl text-xs text-muted-foreground italic">
                    {t("supportTickets.noAttachment")}
                  </div>
                )}
              </div>

              {/* Diagnostic & Technical Context */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono uppercase font-semibold text-muted-foreground">
                  <Terminal className="w-4 h-4 text-primary" />
                  {t("supportTickets.diagnosticContextTitle")}
                </div>
                <div className="p-4 bg-secondary/30 border border-border rounded-xl space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-muted-foreground">{t("supportTickets.originRoute")}</span>
                      <p className="font-mono text-foreground mt-0.5">{selectedTicket.currentRoute || "-"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">{t("supportTickets.clientVersion")}</span>
                      <p className="font-mono text-foreground mt-0.5">{selectedTicket.appVersion || "-"}</p>
                    </div>
                  </div>

                  {selectedTicket.contextData && (
                    <div className="pt-2 border-t border-border/50">
                      <span className="text-muted-foreground block mb-1">{t("supportTickets.contextMetadata")}</span>
                      <pre className="p-2.5 bg-black/40 rounded-lg border border-border/80 font-mono text-[11px] text-emerald-400 overflow-x-auto">
                        {(() => {
                          try {
                            return JSON.stringify(JSON.parse(selectedTicket.contextData), null, 2);
                          } catch {
                            return selectedTicket.contextData;
                          }
                        })()}
                      </pre>
                    </div>
                  )}
                </div>
              </div>

              {/* Email Notification Trace */}
              {selectedTicket.emailError && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase font-semibold text-rose-400">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    {t("supportTickets.emailErrorTitle")}
                  </div>
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-300 font-mono">
                    {selectedTicket.emailError}
                  </div>
                </div>
              )}

              {/* Timestamps */}
              <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground font-mono">
                <span>{t("supportTickets.createdAtLabel", { date: formatTicketDate(selectedTicket.createdAt) })}</span>
                <span>{t("supportTickets.updatedAtLabel", { date: formatTicketDate(selectedTicket.updatedAt) })}</span>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-border bg-secondary/20 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="px-4 py-2 bg-secondary hover:bg-secondary/80 text-foreground text-sm font-medium rounded-lg border border-border transition-colors cursor-pointer"
              >
                {t("common.close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
