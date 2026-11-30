"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Key, Trash2, CheckCircle2, Loader2, ExternalLink, Edit, Users, Lock, ChevronLeft, ChevronRight, FileText, Eye, Search, Filter, Upload, UploadCloud, X, AlertCircle } from "lucide-react";
import { ProvisionEnterpriseModal } from "@/components/ProvisionEnterpriseModal";
import { useI18n } from "@/i18n/I18nProvider";

interface TenantAppUser {
  id: number;
  login: string | null;
  email: string | null;
  isActive: boolean;
  fullName: string | null;
  role: string | null;
  phoneNumber: string | null;
  createdAt: string | null;
}

interface CreationSuccessData {
  name: string;
  slug: string;
  adminUsername: string;
  adminEmail: string;
  adminPassword: string;
  url: string;
}

interface SiteEntry {
  gov?: string;
  address: string;
  isForSale?: boolean;
}

interface Enterprise {
  id: number;
  slug: string;
  name: string;
  email: string | null;
  phone: string | null;
  schemaName: string;
  connectionString: string;
  isActive: boolean;
  plan: string;
  status: string;
  createdAt: string;
  activatedAt: string | null;
  notes: string | null;
  logoUrl?: string | null;
  faviconUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  customDomain?: string | null;
  language?: string | null;
  currency?: string | null;
  isSalingWood?: boolean;
  isManagingConstructions?: boolean;
  isManagingProduction?: boolean;
  planPrice?: number;
  rneDocumentUrl?: string | null;
}

export default function EnterprisesPage() {
  const router = useRouter();
  const { t, tStatus, formatCurrency, formatFileSize, formatNumber } = useI18n();
  const [enterprises, setEnterprises] = useState<Enterprise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [provisioningLoading, setProvisioningLoading] = useState(false);
  const [creationSuccessData, setCreationSuccessData] = useState<CreationSuccessData | null>(null);
  const [existingId, setExistingId] = useState<number | null>(null);
  const [isEditingActive, setIsEditingActive] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"All" | "Active" | "Pending" | "Deactivated">("All");
  const [searchTerm, setSearchTerm] = useState("");

  // Users list slide-over panel state
  const [selectedEnterprise, setSelectedEnterprise] = useState<Enterprise | null>(null);
  const [showUsersPanel, setShowUsersPanel] = useState(false);
  const [tenantUsers, setTenantUsers] = useState<TenantAppUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState("");
  const [usersPage, setUsersPage] = useState(1);
  const [usersPageSize] = useState(5);
  const [totalUsersCount, setTotalUsersCount] = useState(0);

  // Password reset sub-modal state
  const [resetUser, setResetUser] = useState<TenantAppUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetSubmitLoading, setResetSubmitLoading] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState("");

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleteSubmitLoading, setDeleteSubmitLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // RNE Document Upload modal state
  const [rneUploadTarget, setRneUploadTarget] = useState<Enterprise | null>(null);
  const [rneSelectedFile, setRneSelectedFile] = useState<File | null>(null);
  const [rneFileName, setRneFileName] = useState("");
  const [rneFileBytes, setRneFileBytes] = useState<number | null>(null);
  const [rneUploadLoading, setRneUploadLoading] = useState(false);
  const [rneUploadError, setRneUploadError] = useState("");
  const [rneUploadSuccess, setRneUploadSuccess] = useState("");
  const [rneIsDragging, setRneIsDragging] = useState(false);

  // Form states - Create & Provision Unified
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [plan, setPlan] = useState("Trial");
  const [notes, setNotes] = useState("");
  const [isSalingWood, setIsSalingWood] = useState(false);
  const [isManagingConstructions, setIsManagingConstructions] = useState(false);
  const [isManagingProduction, setIsManagingProduction] = useState(false);

  // Branding Customization (Optional)
  const [logoUrl, setLogoUrl] = useState("");
  const [faviconUrl, setFaviconUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#3B82F6");
  const [secondaryColor, setSecondaryColor] = useState("#EBF1FA");
  const [customDomain, setCustomDomain] = useState("");
  const [language, setLanguage] = useState("fr");
  const [currency, setCurrency] = useState("TND");
  const [planPrice, setPlanPrice] = useState<number>(0);

  // Extended Registration Data
  const [description, setDescription] = useState("");
  const [mobileOne, setMobileOne] = useState("");
  const [mobileTwo, setMobileTwo] = useState("");
  const [matriculeFiscal, setMatriculeFiscal] = useState("");
  const [devise, setDevise] = useState("TND");
  const [siegeAddress, setSiegeAddress] = useState("");
  const [commercialRegister, setCommercialRegister] = useState("");
  const [capital, setCapital] = useState("");
  const [nameResponsable, setNameResponsable] = useState("");
  const [surnameResponsable, setSurnameResponsable] = useState("");
  const [positionResponsable, setPositionResponsable] = useState("");
  const [adminSurname, setAdminSurname] = useState("");
  const [sites, setSites] = useState<SiteEntry[]>([]);
  const [rneDocumentUrl, setRneDocumentUrl] = useState("");

  // Admin Credentials
  const [adminUsername, setAdminUsername] = useState("admin");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [hasCustomerPassword, setHasCustomerPassword] = useState(false);

  const clearForm = () => {
    setExistingId(null);
    setIsEditingActive(false);
    setName("");
    setSlug("");
    setEmail("");
    setPhone("");
    setPlan("Trial");
    setPlanPrice(0);
    setNotes("");
    setIsSalingWood(false);
    setIsManagingConstructions(false);
    setIsManagingProduction(false);
    setLogoUrl("");
    setFaviconUrl("");
    setPrimaryColor("#3B82F6");
    setSecondaryColor("#EBF1FA");
    setCustomDomain("");
    setLanguage("fr");
    setCurrency("TND");
    setAdminUsername("admin");
    setAdminEmail("");
    setAdminPassword("");
    setHasCustomerPassword(false);

    setDescription("");
    setMobileOne("");
    setMobileTwo("");
    setMatriculeFiscal("");
    setDevise("TND");
    setSiegeAddress("");
    setCommercialRegister("");
    setCapital("");
    setNameResponsable("");
    setSurnameResponsable("");
    setPositionResponsable("");
    setAdminSurname("");
    setSites([]);
    setRneDocumentUrl("");
  };

  const getHeaders = useCallback(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
    };
  }, []);

  const fetchEnterprises = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/enterprise`, {
        headers: getHeaders(),
      });

      if (res.status === 401) {
        if (typeof window !== "undefined") {
          localStorage.removeItem("token");
        }
        router.push("/login");
        return;
      }

      if (!res.ok) {
        throw new Error(t("enterprises.fetchError"));
      }

      const data = await res.json();
      setEnterprises(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("enterprises.fetchFallbackError"));
    } finally {
      setLoading(false);
    }
  }, [getHeaders, router, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchEnterprises();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchEnterprises]);

  const closeRneModal = useCallback(() => {
    if (rneUploadLoading) return;
    setRneUploadTarget(null);
    setRneSelectedFile(null);
    setRneFileName("");
    setRneFileBytes(null);
    setRneUploadError("");
    setRneUploadSuccess("");
    setRneIsDragging(false);
  }, [rneUploadLoading]);

  // Keyboard shortcut (Escape) to close RNE upload modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && rneUploadTarget && !rneUploadLoading) {
        closeRneModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [rneUploadTarget, rneUploadLoading, closeRneModal]);

  const openRneModal = (ent: Enterprise) => {
    setRneUploadTarget(ent);
    setRneSelectedFile(null);
    setRneFileName("");
    setRneFileBytes(null);
    setRneUploadError("");
    setRneUploadSuccess("");
    setRneIsDragging(false);
  };

  const validateAndSetRneFile = (file: File) => {
    setRneUploadError("");
    setRneUploadSuccess("");

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setRneUploadError(t("enterprises.rnePdfRequiredError"));
      return false;
    }

    if (file.size <= 0) {
      setRneUploadError(t("enterprises.rneEmptyFileError"));
      return false;
    }

    if (file.size > 15 * 1024 * 1024) {
      setRneUploadError(t("enterprises.rneMaxSizeError"));
      return false;
    }

    setRneSelectedFile(file);
    setRneFileName(file.name);
    setRneFileBytes(file.size);
    return true;
  };

  const handleRneFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      validateAndSetRneFile(file);
    }
  };

  const handleRneDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setRneIsDragging(true);
  };

  const handleRneDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setRneIsDragging(false);
  };

  const handleRneDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setRneIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      validateAndSetRneFile(files[0]);
    }
  };

  const handleRemoveRneSelection = () => {
    if (rneUploadLoading) return;
    setRneSelectedFile(null);
    setRneFileName("");
    setRneFileBytes(null);
    setRneUploadError("");
    setRneUploadSuccess("");
  };

  const handleUploadRneSubmit = async () => {
    if (!rneUploadTarget || !rneSelectedFile) return;

    setRneUploadLoading(true);
    setRneUploadError("");
    setRneUploadSuccess("");

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";

      const formData = new FormData();
      formData.append("file", rneSelectedFile);

      const res = await fetch(`${apiBase}admin/enterprise/${rneUploadTarget.id}/upload-rne`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
        },
        body: formData,
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || t("enterprises.rneUploadError"));
      }

      const data = await res.json();
      const updatedUrl = data.rneDocumentUrl;

      setEnterprises((prev) =>
        prev.map((ent) => {
          if (ent.id === rneUploadTarget.id) {
            return {
              ...ent,
              rneDocumentUrl: updatedUrl,
            };
          }
          return ent;
        })
      );

      if (existingId === rneUploadTarget.id) {
        setRneDocumentUrl(updatedUrl);
      }

      setRneUploadSuccess(t("enterprises.rneUploadSuccess"));

      setTimeout(() => {
        closeRneModal();
      }, 700);
    } catch (err: unknown) {
      setRneUploadError(err instanceof Error ? err.message : t("enterprises.rneUploadError"));
    } finally {
      setRneUploadLoading(false);
    }
  };

  const handleCreateAndProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setProvisioningLoading(true);

    const payload = {
      name,
      slug: slug.toLowerCase().trim() || null,
      email: email || null,
      phone: phone || null,
      plan,
      planPrice,
      notes: notes || null,
      logoUrl: logoUrl || null,
      faviconUrl: faviconUrl || null,
      primaryColor: primaryColor || null,
      secondaryColor: secondaryColor || null,
      customDomain: customDomain || null,
      language,
      currency,
      isSalingWood,
      isManagingConstructions,
      isManagingProduction,
      adminUsername,
      adminEmail: adminEmail || email || `admin@${slug || "tenant"}.acya.site`,
      adminPassword: adminPassword.trim() ? adminPassword.trim() : null,
      hasAdminPasswordOverride: Boolean(adminPassword.trim()),
      description: description || null,
      mobileOne: mobileOne || null,
      mobileTwo: mobileTwo || null,
      matriculeFiscal: matriculeFiscal || null,
      devise: devise || null,
      siegeAddress: siegeAddress || null,
      commercialRegister: commercialRegister || null,
      capital: capital || null,
      nameResponsable: nameResponsable || null,
      surnameResponsable: surnameResponsable || null,
      positionResponsable: positionResponsable || null,
      adminSurname: adminSurname || null,
      sites: sites && sites.length > 0 ? sites : null,
    };

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      let res;
      if (isEditingActive && existingId) {
        res = await fetch(`${apiBase}admin/enterprise/${existingId}`, {
          method: "PUT",
          headers: getHeaders(),
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch(`${apiBase}admin/enterprise`, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ ...payload, existingId }),
        });
      }

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || t("enterprises.saveError"));
      }

      if (isEditingActive) {
        setShowCreateModal(false);
        clearForm();
        void fetchEnterprises();
      } else {
        const createdResponse = await res.json();

        setCreationSuccessData({
          name: payload.name,
          slug: createdResponse.slug || payload.slug || "",
          adminUsername,
          adminEmail: payload.adminEmail,
          adminPassword: adminPassword.trim()
            ? adminPassword.trim()
            : hasCustomerPassword
              ? t("enterprises.passwordSetAtRegistration")
              : t("enterprises.passwordAutoGenerated"),
          url: `https://${createdResponse.slug || payload.slug}.acya.site`
        });

        clearForm();
        void fetchEnterprises();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("enterprises.operationFailed"));
    } finally {
      setProvisioningLoading(false);
    }
  };

  const handleOpenEditActive = (ent: Enterprise) => {
    setCreationSuccessData(null);
    setExistingId(ent.id);
    setIsEditingActive(true);
    setName(ent.name);
    setSlug(ent.slug);
    setEmail(ent.email || "");
    setPhone(ent.phone || "");
    setPlan(ent.plan || "Trial");
    setPlanPrice(ent.planPrice || 0);
    setNotes(ent.notes || "");
    setLogoUrl(ent.logoUrl || "");
    setFaviconUrl(ent.faviconUrl || "");
    setPrimaryColor(ent.primaryColor || "#3B82F6");
    setSecondaryColor(ent.secondaryColor || "#EBF1FA");
    setCustomDomain(ent.customDomain || "");
    setLanguage(ent.language || "fr");
    setCurrency(ent.currency || "TND");
    setIsSalingWood(ent.isSalingWood || false);
    setIsManagingConstructions(ent.isManagingConstructions || false);
    setIsManagingProduction(ent.isManagingProduction || false);

    let parsedRne = ent.rneDocumentUrl || "";
    if (!parsedRne && ent.notes) {
      try {
        const payload = JSON.parse(ent.notes);
        parsedRne = payload.rneDocumentUrl || payload.rneDocument || "";
      } catch {
        // ignore invalid JSON notes
      }
    }
    setRneDocumentUrl(parsedRne);

    setShowCreateModal(true);
  };

  const handleOpenDelete = (ent: Enterprise) => {
    setDeleteTarget({ id: ent.id, name: ent.name });
    setDeleteError("");
  };

  const handleDeleteTenantSubmit = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitLoading(true);
    setDeleteError("");
    setError("");
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/enterprise/${deleteTarget.id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || t("enterprises.deleteError"));
      }

      setDeleteTarget(null);
      void fetchEnterprises();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : t("enterprises.deletionFailed"));
    } finally {
      setDeleteSubmitLoading(false);
    }
  };

  const handleToggleStatus = async (ent: Enterprise) => {
    setError("");
    const newStatus = ent.isActive ? "suspend" : "activate";
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/enterprise/${ent.id}/${newStatus}`, {
        method: "PUT",
        headers: getHeaders(),
      });

      if (!res.ok) {
        throw new Error(t("enterprises.statusChangeError"));
      }

      void fetchEnterprises();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("enterprises.statusUpdateError"));
    }
  };

  const handleImpersonate = async (ent: Enterprise) => {
    setError("");
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/enterprise/${ent.id}/impersonate`, {
        headers: getHeaders(),
      });

      if (!res.ok) {
        throw new Error(t("enterprises.impersonateError"));
      }

      const data = await res.json();
      const token = data.token;

      const targetUrl = `https://${ent.slug}.acya.site/login?token=${token}`;
      window.open(targetUrl, "_blank");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("enterprises.impersonateFallbackError"));
    }
  };

  const handleOpenProvisionPending = (ent: Enterprise) => {
    setCreationSuccessData(null);
    setExistingId(ent.id);
    setIsEditingActive(false);
    setName(ent.name);
    setSlug(ent.slug);
    setEmail(ent.email || "");
    setPhone(ent.phone || "");
    setPlan(ent.plan || "Trial");
    setPlanPrice(ent.planPrice || 0);
    setNotes(ent.notes || "");
    setLogoUrl(ent.logoUrl || "");
    setFaviconUrl(ent.faviconUrl || "");
    setPrimaryColor(ent.primaryColor || "#3B82F6");
    setSecondaryColor(ent.secondaryColor || "#EBF1FA");
    setCustomDomain(ent.customDomain || "");
    setLanguage(ent.language || "fr");
    setCurrency(ent.currency || "TND");

    let initialRne = ent.rneDocumentUrl || "";

    if (ent.notes) {
      try {
        const payload = JSON.parse(ent.notes);
        setIsSalingWood(payload.issalingwood ?? payload.isSalingWood ?? ent.isSalingWood ?? false);
        setIsManagingConstructions(payload.ismanagingconstructions ?? payload.isManagingConstructions ?? ent.isManagingConstructions ?? false);
        setIsManagingProduction(payload.ismanagingproduction ?? payload.isManagingProduction ?? ent.isManagingProduction ?? false);

        setDescription(payload.description || "");
        setMobileOne(payload.mobileOne || "");
        setMobileTwo(payload.mobileTwo || "");
        setMatriculeFiscal(payload.matriculeFiscal || "");
        setDevise(payload.devise || payload.currency || ent.currency || "TND");
        if (payload.currency || payload.devise) {
          setCurrency(payload.currency || payload.devise);
        }
        setSiegeAddress(payload.siegeAddress || "");
        setCommercialRegister(payload.commercialregister || payload.commercialRegister || "");
        setCapital(payload.capital || "");
        setNameResponsable(payload.nameResponsable || "");
        setSurnameResponsable(payload.surnameResponsable || "");
        setPositionResponsable(payload.positionResponsable || "");
        setSites(payload.sites || []);
        if (!initialRne) {
          initialRne = payload.rneDocumentUrl || payload.rneDocument || "";
        }

        if (payload.user) {
          setAdminUsername(payload.user.name || "admin");
          setAdminSurname(payload.user.surname || "");
          setAdminEmail(payload.user.email || payload.email || ent.email || "");
          setAdminPassword("");
          setHasCustomerPassword(Boolean(payload.user.hasPassword || payload.user.passwordHash || payload.user.password));
        } else {
          setAdminUsername("admin");
          setAdminSurname("");
          setAdminEmail(ent.email || "");
          setAdminPassword("");
          setHasCustomerPassword(false);
        }
      } catch {
        setIsSalingWood(ent.isSalingWood ?? false);
        setIsManagingConstructions(ent.isManagingConstructions ?? false);
        setIsManagingProduction(ent.isManagingProduction ?? false);
        setDescription("");
        setMobileOne("");
        setMobileTwo("");
        setMatriculeFiscal("");
        setDevise(ent.currency || "TND");
        setSiegeAddress("");
        setCommercialRegister("");
        setCapital("");
        setNameResponsable("");
        setSurnameResponsable("");
        setPositionResponsable("");
        setAdminSurname("");
        setSites([]);
        setAdminUsername("admin");
        setAdminEmail(ent.email || "");
        setAdminPassword("");
      }
    } else {
      setIsSalingWood(ent.isSalingWood ?? false);
      setIsManagingConstructions(ent.isManagingConstructions ?? false);
      setIsManagingProduction(ent.isManagingProduction ?? false);
      setDescription("");
      setMobileOne("");
      setMobileTwo("");
      setMatriculeFiscal("");
      setDevise(ent.currency || "TND");
      setSiegeAddress("");
      setCommercialRegister("");
      setCapital("");
      setNameResponsable("");
      setSurnameResponsable("");
      setPositionResponsable("");
      setAdminSurname("");
      setSites([]);
      setAdminUsername("admin");
      setAdminEmail(ent.email || "");
      setAdminPassword("");
    }

    setRneDocumentUrl(initialRne);
    setShowCreateModal(true);
  };

  const handlePlanChange = (selectedPlan: string) => {
    setPlan(selectedPlan);
    if (selectedPlan === "Starter") {
      setPlanPrice(90);
    } else if (selectedPlan === "Pro") {
      setPlanPrice(99);
    } else if (selectedPlan === "Trial") {
      setPlanPrice(0);
    } else if (selectedPlan === "Enterprise") {
      setPlanPrice(299);
    }
  };

  const fetchTenantUsers = async (ent: Enterprise, pageNum: number) => {
    setUsersLoading(true);
    setUsersError("");
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/enterprise/${ent.id}/users?page=${pageNum}&pageSize=${usersPageSize}`, {
        headers: getHeaders(),
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || t("enterprises.fetchUsersError"));
      }

      const data = await res.json();
      setTenantUsers(data.users || []);
      setTotalUsersCount(data.totalCount || 0);
    } catch (err: unknown) {
      setUsersError(err instanceof Error ? err.message : t("enterprises.fetchUsersFallbackError"));
    } finally {
      setUsersLoading(false);
    }
  };

  const handleOpenUsers = (ent: Enterprise) => {
    setSelectedEnterprise(ent);
    setTenantUsers([]);
    setTotalUsersCount(0);
    setUsersPage(1);
    setUsersError("");
    setShowUsersPanel(true);
    void fetchTenantUsers(ent, 1);
  };

  const handlePageChange = (newPage: number) => {
    if (!selectedEnterprise) return;
    setUsersPage(newPage);
    void fetchTenantUsers(selectedEnterprise, newPage);
  };

  const handleInitiatePasswordReset = (user: TenantAppUser) => {
    setResetUser(user);
    setNewPassword("");
    setResetSuccessMsg("");
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnterprise || !resetUser || !newPassword) return;
    setResetSubmitLoading(true);
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/enterprise/${selectedEnterprise.id}/users/${resetUser.id}/reset-password`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify({ newPassword }),
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || t("enterprises.resetPasswordError"));
      }

      setResetSuccessMsg(t("enterprises.resetPasswordSuccess"));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : t("enterprises.resetFailedAlert"));
    } finally {
      setResetSubmitLoading(false);
    }
  };

  const filteredEnterprises = enterprises.filter((ent) => {
    if (statusFilter === "Pending" && ent.status !== "Pending") return false;
    if (statusFilter === "Active" && (!ent.isActive || ent.status === "Pending")) return false;
    if (statusFilter === "Deactivated" && (ent.isActive || ent.status === "Pending")) return false;

    if (searchTerm) {
      const s = searchTerm.trim().toLowerCase();
      const matchesName = ent.name?.toLowerCase().includes(s);
      const matchesSlug = ent.slug?.toLowerCase().includes(s);
      const matchesEmail = ent.email?.toLowerCase().includes(s);
      const matchesPlan = ent.plan?.toLowerCase().includes(s);
      const matchesDomain = ent.customDomain?.toLowerCase().includes(s);
      return matchesName || matchesSlug || matchesEmail || matchesPlan || matchesDomain;
    }
    return true;
  });

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">{t("enterprises.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("enterprises.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreationSuccessData(null);
            setExistingId(null);
            setIsEditingActive(false);
            setName("");
            setSlug("");
            setEmail("");
            setPhone("");
            setPlan("Trial");
            setPlanPrice(0);
            setNotes("");
            setIsSalingWood(false);
            setIsManagingConstructions(false);
            setIsManagingProduction(false);
            setLogoUrl("");
            setFaviconUrl("");
            setPrimaryColor("#3B82F6");
            setCustomDomain("");
            setLanguage("fr");
            setCurrency("TND");
            setAdminUsername("admin");
            setAdminEmail("");
            setAdminPassword("");
            setShowCreateModal(true);
          }}
          className="px-4 py-2.5 bg-primary text-primary-foreground font-medium rounded-md hover:bg-primary/90 transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:scale-[1.02] cursor-pointer shrink-0"
        >
          {t("enterprises.registerProvisionBtn")}
        </button>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg font-mono text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass-panel p-12 text-center text-muted-foreground font-mono">
          {t("enterprises.loadingRegistry")}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Controls Bar: Search & Status Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-card/50 p-4 rounded-xl border border-border">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={t("enterprises.searchPlaceholder")}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg pl-9 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <Filter className="w-4 h-4 text-muted-foreground mr-1 shrink-0" />
              {(["All", "Active", "Pending", "Deactivated"] as const).map((filter) => {
                const count = enterprises.filter((ent) => {
                  if (filter === "All") return true;
                  if (filter === "Pending") return ent.status === "Pending";
                  if (filter === "Active") return ent.isActive && ent.status !== "Pending";
                  if (filter === "Deactivated") return !ent.isActive && ent.status !== "Pending";
                  return true;
                }).length;

                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setStatusFilter(filter)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      statusFilter === filter
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary"
                    }`}
                  >
                    {tStatus(filter).toUpperCase()} ({formatNumber(count)})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-panel rounded-xl overflow-hidden bg-card/25 border border-border/50 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-secondary/30">
                  <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("enterprises.colEnterpriseName")}</th>
                  <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("enterprises.colUrlSlug")}</th>
                  <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("enterprises.colDbSchema")}</th>
                  <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("enterprises.colPlan")}</th>
                  <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("enterprises.colDocRne")}</th>
                  <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("enterprises.colStatus")}</th>
                  <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider text-right">{t("enterprises.colActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredEnterprises.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground font-mono">
                      {t("enterprises.noEnterprisesFound")}
                    </td>
                  </tr>
                ) : (
                  filteredEnterprises.map((ent) => {
                    const docUrl = ent.rneDocumentUrl || (() => {
                      if (ent.notes) {
                        try {
                          const parsed = JSON.parse(ent.notes);
                          return parsed.rneDocumentUrl || parsed.rneDocument || null;
                        } catch {
                          return null;
                        }
                      }
                      return null;
                    })();

                    return (
                      <tr key={ent.id} className="hover:bg-secondary/20 transition-colors group">
                        <td className="px-6 py-4">
                          <div className="font-semibold text-sm text-slate-100">{ent.name}</div>
                          <div className="text-xs text-muted-foreground font-mono mt-0.5">
                            {t("enterprises.idPrefix", { id: ent.id.toString().padStart(4, "0") })}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <a
                            href={`https://${ent.slug}.acya.site`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-sm text-primary hover:underline inline-flex items-center gap-1"
                          >
                            {ent.slug}.acya.site
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                        <td className="px-6 py-4 font-mono text-sm text-muted-foreground">
                          {ent.schemaName}
                        </td>
                        <td className="px-6 py-4 text-slate-200 whitespace-nowrap">
                          <div className="text-sm font-mono">
                            {ent.plan === "Trial" ? t("statuses.trial") : ent.plan}
                          </div>
                          <div className="text-xs text-muted-foreground font-mono mt-0.5">
                            {ent.plan === "Trial"
                              ? t("common.free")
                              : `${formatCurrency(ent.planPrice || 0, ent.currency || "TND")}${t("common.perMonth")}`}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          {docUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                const win = window.open();
                                if (win) {
                                  win.document.write(`<iframe src="${docUrl}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-semibold hover:bg-cyan-500/20 transition-all cursor-pointer shadow-xs whitespace-nowrap"
                              title={t("enterprises.viewRneTooltip")}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{t("enterprises.viewRneBtn")}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openRneModal(ent)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold hover:bg-amber-500/20 active:scale-[0.96] transition-all cursor-pointer shadow-xs whitespace-nowrap"
                              title={t("enterprises.uploadRneTooltip", { name: ent.name })}
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{t("enterprises.uploadRneBtn")}</span>
                            </button>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {ent.status === "Pending" ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border bg-amber-500/10 text-amber-500 border-amber-500/20 shadow-[0_0_10px_rgba(245,158,11,0.1)]">
                              <span className="w-1.5 h-1.5 rounded-full mr-2 bg-amber-500 animate-pulse"></span>
                              {t("statuses.pending")}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleToggleStatus(ent)}
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border cursor-pointer hover:brightness-110 transition-all ${
                                ent.isActive
                                  ? "bg-primary/10 text-primary border-primary/20 shadow-[0_0_10px_rgba(16,185,129,0.1)]"
                                  : "bg-destructive/10 text-destructive border-destructive/20"
                              }`}
                              title={ent.isActive ? t("enterprises.clickToDeactivate") : t("enterprises.clickToActivate")}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full mr-2 ${ent.isActive ? "bg-primary" : "bg-destructive"}`}></span>
                              {ent.isActive ? t("statuses.active") : t("statuses.deactivated")}
                            </button>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right space-x-3 whitespace-nowrap">
                          {ent.status === "Pending" ? (
                            <button
                              type="button"
                              onClick={() => handleOpenProvisionPending(ent)}
                              className="text-xs font-semibold text-amber-500 hover:underline cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {t("enterprises.confirmAndProvisionBtn")}
                            </button>
                          ) : (
                            <>
                              {ent.isActive && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleImpersonate(ent)}
                                    className="text-xs font-semibold text-primary hover:underline cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Key className="w-3 h-3" />
                                    {t("enterprises.impersonateBtn")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenUsers(ent)}
                                    className="text-xs font-semibold text-indigo-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Users className="w-3.5 h-3.5" />
                                    {t("enterprises.usersBtn")}
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenEditActive(ent)}
                                className="text-xs font-semibold text-cyan-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                              >
                                <Edit className="w-3 h-3" />
                                {t("common.edit")}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenDelete(ent)}
                            className="text-xs font-medium text-destructive hover:underline cursor-pointer inline-flex items-center gap-1"
                            title={t("enterprises.deleteTenantTooltip")}
                            aria-label={t("enterprises.deleteTenantTooltip")}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* UNIFIED CREATE & PROVISION TENANT MODAL */}
      <ProvisionEnterpriseModal
        isOpen={showCreateModal}
        onClose={() => {
          if (!provisioningLoading) {
            setShowCreateModal(false);
          }
        }}
        onSubmit={handleCreateAndProvision}
        provisioningLoading={provisioningLoading}
        creationSuccessData={creationSuccessData}
        existingId={existingId}
        isEditingActive={isEditingActive}
        error={error}
        name={name}
        setName={setName}
        slug={slug}
        setSlug={setSlug}
        email={email}
        setEmail={setEmail}
        phone={phone}
        setPhone={setPhone}
        plan={plan}
        handlePlanChange={handlePlanChange}
        planPrice={planPrice}
        setPlanPrice={setPlanPrice}
        matriculeFiscal={matriculeFiscal}
        devise={devise}
        siegeAddress={siegeAddress}
        commercialRegister={commercialRegister}
        capital={capital}
        nameResponsable={nameResponsable}
        surnameResponsable={surnameResponsable}
        positionResponsable={positionResponsable}
        sites={sites}
        rneDocumentUrl={rneDocumentUrl}
        onOpenRneUpload={() => {
          if (existingId) {
            const targetEnt = enterprises.find((e) => e.id === existingId);
            if (targetEnt) openRneModal(targetEnt);
          }
        }}
        adminUsername={adminUsername}
        setAdminUsername={setAdminUsername}
        adminEmail={adminEmail}
        setAdminEmail={setAdminEmail}
        adminPassword={adminPassword}
        setAdminPassword={setAdminPassword}
        hasCustomerPassword={hasCustomerPassword}
        logoUrl={logoUrl}
        setLogoUrl={setLogoUrl}
        faviconUrl={faviconUrl}
        setFaviconUrl={setFaviconUrl}
        primaryColor={primaryColor}
        setPrimaryColor={setPrimaryColor}
        secondaryColor={secondaryColor}
        setSecondaryColor={setSecondaryColor}
        customDomain={customDomain}
        setCustomDomain={setCustomDomain}
        language={language}
        setLanguage={setLanguage}
        currency={currency}
        setCurrency={setCurrency}
        isSalingWood={isSalingWood}
        setIsSalingWood={setIsSalingWood}
        isManagingConstructions={isManagingConstructions}
        setIsManagingConstructions={setIsManagingConstructions}
        isManagingProduction={isManagingProduction}
        setIsManagingProduction={setIsManagingProduction}
        notes={notes}
        setNotes={setNotes}
      />

      {/* CONNECTED TENANT USERS SLIDE-OVER DRAWER */}
      {showUsersPanel && selectedEnterprise && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={() => setShowUsersPanel(false)}
          />

          <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-2xl bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col">
              {/* Header */}
              <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-secondary/10">
                <div>
                  <h2 className="text-xl font-bold font-mono text-slate-100 flex items-center gap-2">
                    <Users className="text-indigo-400 w-5 h-5" />
                    {t("enterprises.usersDrawerTitle", { name: selectedEnterprise.name.toUpperCase() })}
                  </h2>
                  <p className="text-xs text-muted-foreground font-mono mt-1">
                    {t("enterprises.schemaPrefix", { schema: selectedEnterprise.schemaName })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUsersPanel(false)}
                  aria-label={t("common.close")}
                  className="text-muted-foreground hover:text-foreground text-2xl font-semibold cursor-pointer"
                >
                  &times;
                </button>
              </div>

              {/* Content Area */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {usersError && (
                  <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg font-mono text-sm">
                    {usersError}
                  </div>
                )}

                {usersLoading ? (
                  <div className="p-12 text-center text-muted-foreground font-mono flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                    <span>{t("enterprises.loadingUsers")}</span>
                  </div>
                ) : tenantUsers.length === 0 ? (
                  <div className="text-center p-12 text-muted-foreground font-mono border border-dashed border-slate-800 rounded-xl">
                    {t("enterprises.noUsersFound")}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center text-xs font-mono text-muted-foreground">
                      <span>
                        {t("enterprises.showingUsersCount", {
                          shown: formatNumber(tenantUsers.length),
                          total: formatNumber(totalUsersCount),
                        })}
                      </span>
                    </div>

                    <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-800 bg-slate-900/50">
                            <th className="px-4 py-3 text-xs font-mono text-muted-foreground font-medium uppercase">{t("enterprises.colUserDetails")}</th>
                            <th className="px-4 py-3 text-xs font-mono text-muted-foreground font-medium uppercase">{t("enterprises.colRole")}</th>
                            <th className="px-4 py-3 text-xs font-mono text-muted-foreground font-medium uppercase">{t("enterprises.colStatus")}</th>
                            <th className="px-4 py-3 text-xs font-mono text-muted-foreground font-medium uppercase text-right">{t("enterprises.colActions")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {tenantUsers.map((user) => (
                            <tr key={user.id} className="hover:bg-slate-900/40 transition-colors text-sm">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-slate-100">{user.fullName || t("common.notAvailable")}</div>
                                <div className="text-xs text-muted-foreground font-mono mt-0.5">
                                  {t("enterprises.loginPrefix", { login: user.login || "" })}
                                </div>
                                {user.email && <div className="text-xs text-muted-foreground/80 mt-0.5">{user.email}</div>}
                                {user.phoneNumber && <div className="text-xs text-muted-foreground/60 mt-0.5">📞 {user.phoneNumber}</div>}
                              </td>
                              <td className="px-4 py-3">
                                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                  {user.role}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                  user.isActive
                                    ? "bg-primary/10 text-primary border-primary/20 shadow-[0_0_10px_rgba(16,185,129,0.1)]"
                                    : "bg-destructive/10 text-destructive border-destructive/20"
                                }`}>
                                  <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${user.isActive ? "bg-primary" : "bg-destructive"}`}></span>
                                  {user.isActive ? t("statuses.active") : t("statuses.inactive")}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleInitiatePasswordReset(user)}
                                  className="text-xs font-semibold text-amber-500 hover:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Lock className="w-3 h-3" />
                                  {t("enterprises.resetPassBtn")}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Controls */}
                    <div className="flex justify-between items-center pt-2">
                      <button
                        type="button"
                        onClick={() => handlePageChange(usersPage - 1)}
                        disabled={usersPage <= 1}
                        className="px-3 py-1.5 bg-slate-850 hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-slate-850 text-xs font-semibold font-mono text-slate-200 border border-slate-800 rounded transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        {t("common.prevShort")}
                      </button>
                      <span className="text-xs font-mono text-muted-foreground">
                        {t("enterprises.pageOf", {
                          page: formatNumber(usersPage),
                          totalPages: formatNumber(Math.ceil(totalUsersCount / usersPageSize) || 1),
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePageChange(usersPage + 1)}
                        disabled={usersPage * usersPageSize >= totalUsersCount}
                        className="px-3 py-1.5 bg-slate-850 hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-slate-850 text-xs font-semibold font-mono text-slate-200 border border-slate-800 rounded transition-all cursor-pointer inline-flex items-center gap-1"
                      >
                        {t("common.nextShort")}
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PASSWORD RESET MODAL */}
      {resetUser && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-6 rounded-xl space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-md font-bold font-mono text-slate-100 flex items-center gap-2">
                <Lock className="text-amber-500 w-4 h-4" />
                {t("enterprises.resetPasswordTitle", { login: resetUser.login || "" })}
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (!resetSubmitLoading) {
                    setResetUser(null);
                    setNewPassword("");
                    setResetSuccessMsg("");
                  }
                }}
                aria-label={t("common.close")}
                className="text-muted-foreground hover:text-foreground text-xl font-bold cursor-pointer"
                disabled={resetSubmitLoading}
              >
                &times;
              </button>
            </div>

            {resetSuccessMsg ? (
              <div className="space-y-4 py-4 text-center">
                <div className="p-3 bg-primary/10 border border-primary/20 text-primary rounded-lg font-mono text-sm">
                  {resetSuccessMsg}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResetUser(null);
                    setNewPassword("");
                    setResetSuccessMsg("");
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-white text-xs font-mono uppercase rounded cursor-pointer"
                >
                  {t("common.close")}
                </button>
              </div>
            ) : (
              <form onSubmit={handlePasswordResetSubmit} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-mono uppercase text-muted-foreground">{t("enterprises.newPasswordLabel")}</label>
                  <input
                    type="text"
                    required
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm font-mono text-slate-100"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t("enterprises.newPasswordPlaceholder")}
                    disabled={resetSubmitLoading}
                  />
                </div>
                <div className="flex gap-3 justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setResetUser(null)}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-750 text-xs font-mono uppercase text-slate-300 rounded cursor-pointer"
                    disabled={resetSubmitLoading}
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-xs font-mono text-white rounded cursor-pointer flex items-center gap-1 shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                    disabled={resetSubmitLoading}
                  >
                    {resetSubmitLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : t("enterprises.resetNowBtn")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-6 rounded-xl space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-md font-bold font-mono text-destructive flex items-center gap-2">
                <Trash2 className="text-destructive w-4 h-4" />
                {t("enterprises.deleteTenantTitle", { name: deleteTarget.name })}
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (!deleteSubmitLoading) {
                    setDeleteTarget(null);
                  }
                }}
                aria-label={t("common.close")}
                className="text-muted-foreground hover:text-foreground text-xl font-bold cursor-pointer"
                disabled={deleteSubmitLoading}
              >
                &times;
              </button>
            </div>

            {deleteError && (
              <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg font-mono text-xs">
                {deleteError}
              </div>
            )}

            <div className="space-y-3">
              <div className="p-3.5 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg text-xs leading-relaxed font-mono">
                <span className="font-bold text-red-500">{t("enterprises.deleteWarningPrefix")}</span>{" "}
                {t("enterprises.deleteWarningBodyBefore")}{" "}
                <span className="font-bold text-slate-100">&ldquo;{deleteTarget.name}&rdquo;</span>?
                <br /><br />
                {t("enterprises.deleteWarningBodyAfter")}
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-750 text-xs font-mono uppercase text-slate-300 rounded cursor-pointer"
                disabled={deleteSubmitLoading}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteTenantSubmit()}
                className="px-3 py-1.5 bg-destructive hover:bg-destructive/90 text-xs font-mono text-white rounded cursor-pointer flex items-center gap-1 shadow-[0_0_15px_rgba(239,68,68,0.2)]"
                disabled={deleteSubmitLoading}
              >
                {deleteSubmitLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : t("enterprises.deleteForeverBtn")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RNE DOCUMENT UPLOAD MODAL */}
      {rneUploadTarget && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[60] animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget && !rneUploadLoading) {
              closeRneModal();
            }
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rne-modal-title"
        >
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5 animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center p-1.5 shrink-0 shadow-inner">
                  <Image src="/images/rne-logo.png" alt="Logo RNE" width={28} height={28} className="h-7 w-auto object-contain" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 id="rne-modal-title" className="text-base font-bold text-slate-100">
                      {t("enterprises.rneModalTitle")}
                    </h3>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                      {t("enterprises.rneOfficialBadge")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 font-medium mt-0.5">
                    {t("enterprises.rneEnterpriseLabel")}{" "}
                    <span className="text-slate-100 font-semibold">{rneUploadTarget.name}</span>
                    <span className="font-mono text-muted-foreground text-[11px] ml-1.5">
                      ({t("enterprises.idPrefix", { id: rneUploadTarget.id.toString().padStart(4, "0") })})
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {t("enterprises.rneModalSubtitle")}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeRneModal}
                disabled={rneUploadLoading}
                className="text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-800/80 transition-colors disabled:opacity-50 cursor-pointer"
                aria-label={t("common.close")}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {rneUploadError && (
              <div className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-2.5 text-xs text-red-400 animate-in fade-in duration-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span className="leading-relaxed">{rneUploadError}</span>
              </div>
            )}

            {rneUploadSuccess && (
              <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-start gap-2.5 text-xs text-emerald-400 animate-in fade-in duration-200">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <span className="leading-relaxed">{rneUploadSuccess}</span>
              </div>
            )}

            <div className="space-y-3">
              {!rneSelectedFile ? (
                <label
                  onDragOver={handleRneDragOver}
                  onDragLeave={handleRneDragLeave}
                  onDrop={handleRneDrop}
                  className={`flex flex-col items-center justify-center w-full h-44 border-2 border-dashed rounded-xl cursor-pointer transition-all group relative overflow-hidden select-none ${
                    rneIsDragging
                      ? "border-cyan-400 bg-cyan-500/10 scale-[1.01]"
                      : "border-slate-700/80 bg-slate-950/40 hover:bg-slate-800/40 hover:border-cyan-500/50"
                  }`}
                >
                  <div className="flex flex-col items-center justify-center p-6 text-center">
                    <div className="w-12 h-12 mb-3 rounded-full bg-slate-900 border border-slate-700/80 flex items-center justify-center text-cyan-400 shadow-md group-hover:scale-110 group-hover:text-cyan-300 transition-all">
                      <UploadCloud className="w-6 h-6" />
                    </div>
                    <p className="mb-1 text-sm font-semibold text-slate-200">
                      <span className="text-cyan-400 underline underline-offset-2">{t("enterprises.rneClickToUpload")}</span>{" "}
                      {t("enterprises.rnePdfLabel")}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {t("enterprises.rneOrDragDrop")}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono mt-2">
                      {t("enterprises.rnePdfOnlyHint")}
                    </p>
                  </div>
                  <input
                    id="rne-file-upload-input"
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    disabled={rneUploadLoading}
                    onChange={handleRneFileChange}
                  />
                </label>
              ) : (
                <div className="p-4 bg-slate-950/60 border border-emerald-500/30 rounded-xl flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0 p-1.5">
                      <FileText className="w-6 h-6 text-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-slate-100 truncate max-w-[240px] sm:max-w-xs">
                          {rneFileName}
                        </p>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        <span className="font-mono tabular-nums">{formatFileSize(rneFileBytes)}</span> •{" "}
                        <span className="text-emerald-400 font-medium">{t("enterprises.rneReadyToSend")}</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleRemoveRneSelection}
                    disabled={rneUploadLoading}
                    className="text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg p-2 transition-all cursor-pointer shrink-0 ml-2 active:scale-[0.96]"
                    title={t("enterprises.rneRemoveReplaceTooltip")}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={closeRneModal}
                disabled={rneUploadLoading}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer transition-colors active:scale-[0.96] disabled:opacity-50"
              >
                {t("common.cancel")}
              </button>

              <button
                type="button"
                onClick={() => void handleUploadRneSubmit()}
                disabled={!rneSelectedFile || rneUploadLoading}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-2 transition-all shadow-[0_0_15px_rgba(6,182,212,0.25)] active:scale-[0.96]"
              >
                {rneUploadLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t("enterprises.rneUploading")}</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t("enterprises.rneUploadDocumentBtn")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
