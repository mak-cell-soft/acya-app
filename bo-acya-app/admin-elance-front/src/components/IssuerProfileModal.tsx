"use client";

import React, { useEffect, useState } from "react";
import { X, Save, Loader2, Building2, CheckCircle2, AlertCircle } from "lucide-react";
import type { BillingIssuerProfile } from "@/components/SubscriptionInvoiceModal";

interface IssuerProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const EMPTY_PROFILE: BillingIssuerProfile = {
  companyName: "",
  address: "",
  matriculeFiscal: "",
  commercialRegister: "",
  email: "",
  phone: "",
  website: "",
  bankName: "",
  bankRib: "",
  bankIban: "",
  bankBic: "",
  vatRatePercent: null,
  paymentTerms: "",
  paymentInstructions: "",
  legalNotice: "",
};

export function IssuerProfileModal({ isOpen, onClose, onSaved }: IssuerProfileModalProps) {
  const [form, setForm] = useState<BillingIssuerProfile>(EMPTY_PROFILE);
  const [vatInput, setVatInput] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const timer = setTimeout(() => {
      if (cancelled) return;
      setError(null);
      setSavedNotice(false);
      setLoading(true);

      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      fetch(`${apiBase}admin/billing/issuer-profile`, {
        headers,
        credentials: "same-origin",
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(await res.text());
          return res.json();
        })
        .then((json: { profile: BillingIssuerProfile }) => {
          if (cancelled) return;
          const p = json.profile || {};
          setForm({
            companyName: p.companyName || "",
            address: p.address || "",
            matriculeFiscal: p.matriculeFiscal || "",
            commercialRegister: p.commercialRegister || "",
            email: p.email || "",
            phone: p.phone || "",
            website: p.website || "",
            bankName: p.bankName || "",
            bankRib: p.bankRib || "",
            bankIban: p.bankIban || "",
            bankBic: p.bankBic || "",
            vatRatePercent: p.vatRatePercent ?? null,
            paymentTerms: p.paymentTerms || "",
            paymentInstructions: p.paymentInstructions || "",
            legalNotice: p.legalNotice || "",
          });
          setVatInput(
            p.vatRatePercent !== null && p.vatRatePercent !== undefined
              ? String(p.vatRatePercent)
              : ""
          );
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : "Erreur de chargement du profil émetteur.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    let parsedVat: number | null = null;
    if (vatInput.trim() !== "") {
      const n = Number(vatInput.replace(",", "."));
      if (isNaN(n) || n < 0 || n > 100) {
        setError("Le taux de TVA doit être compris entre 0 et 100 %.");
        return;
      }
      parsedVat = n;
    }

    setSaving(true);
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`${apiBase}admin/billing/issuer-profile`, {
        method: "PUT",
        headers,
        credentials: "same-origin",
        body: JSON.stringify({
          ...form,
          vatRatePercent: parsedVat,
        }),
      });

      if (!res.ok) {
        throw new Error((await res.text()) || "Échec de l'enregistrement.");
      }

      setSavedNotice(true);
      onSaved?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Échec de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  const updateField = (key: keyof BillingIssuerProfile, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div
      className="no-print fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Paramètres émetteur ACYA"
    >
      <div className="w-full max-w-2xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <header className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-primary" />
            <div>
              <h2 className="text-sm font-mono font-bold text-slate-100">
                Profil Émetteur ACYA (Factures SaaS)
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Mentions légales, fiscales et bancaires affichées sur les factures d&apos;abonnement.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-muted-foreground font-mono">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Chargement...</span>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive font-mono flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {savedNotice && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Profil émetteur ACYA enregistré avec succès.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Raison sociale
                  </label>
                  <input
                    type="text"
                    value={form.companyName || ""}
                    onChange={(e) => updateField("companyName", e.target.value)}
                    placeholder="Ex: ACYA Consulting SUARL"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Matricule Fiscal
                  </label>
                  <input
                    type="text"
                    value={form.matriculeFiscal || ""}
                    onChange={(e) => updateField("matriculeFiscal", e.target.value)}
                    placeholder="Ex: 1234567/A/M/000"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Adresse du siège social
                  </label>
                  <input
                    type="text"
                    value={form.address || ""}
                    onChange={(e) => updateField("address", e.target.value)}
                    placeholder="Rue, Code Postal, Ville, Tunisie"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    RNE / Registre de commerce
                  </label>
                  <input
                    type="text"
                    value={form.commercialRegister || ""}
                    onChange={(e) => updateField("commercialRegister", e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Taux de TVA (%) — Laisser vide si non configuré
                  </label>
                  <input
                    type="text"
                    value={vatInput}
                    onChange={(e) => setVatInput(e.target.value)}
                    placeholder="Ex: 19 ou 0"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Email de facturation
                  </label>
                  <input
                    type="email"
                    value={form.email || ""}
                    onChange={(e) => updateField("email", e.target.value)}
                    placeholder="facturation@acya.site"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Téléphone
                  </label>
                  <input
                    type="text"
                    value={form.phone || ""}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="+216 ..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Banque
                  </label>
                  <input
                    type="text"
                    value={form.bankName || ""}
                    onChange={(e) => updateField("bankName", e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    RIB
                  </label>
                  <input
                    type="text"
                    value={form.bankRib || ""}
                    onChange={(e) => updateField("bankRib", e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    IBAN
                  </label>
                  <input
                    type="text"
                    value={form.bankIban || ""}
                    onChange={(e) => updateField("bankIban", e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    BIC / SWIFT
                  </label>
                  <input
                    type="text"
                    value={form.bankBic || ""}
                    onChange={(e) => updateField("bankBic", e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-3">
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Conditions de paiement
                  </label>
                  <input
                    type="text"
                    value={form.paymentTerms || ""}
                    onChange={(e) => updateField("paymentTerms", e.target.value)}
                    placeholder="Ex: Paiement à réception / sous 30 jours par virement bancaire"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Instructions de paiement
                  </label>
                  <textarea
                    rows={2}
                    value={form.paymentInstructions || ""}
                    onChange={(e) => updateField("paymentInstructions", e.target.value)}
                    placeholder="Ex: Merci d'indiquer le numéro de facture en référence de virement."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-muted-foreground uppercase text-[10px]">
                    Mentions légales (Pied de page)
                  </label>
                  <textarea
                    rows={2}
                    value={form.legalNotice || ""}
                    onChange={(e) => updateField("legalNotice", e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-100"
                  />
                </div>
              </div>
            </>
          )}

          <div className="pt-3 border-t border-slate-800 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-mono font-medium cursor-pointer"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={saving || loading}
              className="px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-mono font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Enregistrer</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
