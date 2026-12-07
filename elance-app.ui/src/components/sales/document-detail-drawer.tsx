'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Printer,
  Calendar,
  User,
  Truck,
  Building,
  FileText,
  DollarSign,
  ArrowRight,
  TrendingDown,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Download,
  CreditCard,
  Layers
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { generateValiditySentence } from '@/lib/quotation-utils';
import { documentService } from '@/services/components/document.service';
import { paymentService } from '@/services/components/payment.service';
import { DocumentTypes, DocStatus, Document } from '@/types/document';
import { Payment } from '@/types/payment';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { getClientName, getClientAddress, getTvaCode } from '@/components/print/print-utils';
import {
  PaymentStatusBadge,
  resolveDocumentPaymentDisplay
} from '@/components/sales/payment-status-display';

interface DocumentDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: number | null;
  onNavigateToRelated?: (id: number) => void;
  onPrint?: (doc: Document) => void;
}

export function DocumentDetailDrawer({
  isOpen,
  onClose,
  documentId,
  onNavigateToRelated,
  onPrint
}: DocumentDetailDrawerProps) {
  const [doc, setDoc] = useState<Document | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (isOpen && documentId) {
      setLoading(true);
      setPayments([]);
      documentService
        .getById(documentId)
        .then(async (data) => {
          if (!active) return;
          setDoc(data);
          if (
            data &&
            !data.isdeleted &&
            (data.type === DocumentTypes.customerDeliveryNote ||
              data.type === DocumentTypes.customerInvoice)
          ) {
            const targetPaymentDocId = data.payment_summary?.linked_invoice?.id ?? data.id;
            try {
              const docPayments = await paymentService.getByDocumentId(targetPaymentDocId);
              if (active) {
                setPayments(docPayments || []);
              }
            } catch {
              if (active) setPayments([]);
            }
          }
        })
        .catch((err) => {
          console.error('Failed to fetch document details:', err);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setDoc(null);
      setPayments([]);
    }
    return () => {
      active = false;
    };
  }, [isOpen, documentId]);

  // Helper to format currency
  const formatMoney = (amount: number, currencyCode?: string) => {
    const symbol = currencyCode === 'EUR' ? '€' : currencyCode === 'USD' ? '$' : 'DT';
    return `${(amount || 0).toLocaleString('fr-FR', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3
    })} ${symbol}`;
  };

  const stampAmount = doc?.taxe ? parseFloat(doc.taxe.value || '0') : 0;

  const formatQuantity = (qty: number, unit?: string | null) => {
    const isM3 = unit?.toUpperCase().includes('M3') || unit?.toUpperCase().includes('MÈTRE 3') || unit?.toUpperCase().includes('METRE 3');
    if (isM3) {
      return qty.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    } else {
      return qty.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
    }
  };

  // Map doc type to readable name & styling classes
  const getDocTypeInfo = (type: DocumentTypes) => {
    switch (type) {
      case DocumentTypes.customerQuote:
        return { label: 'Devis Client', color: 'bg-blue-50 text-blue-800 border-blue-200' };
      case DocumentTypes.customerOrder:
        return { label: 'Commande Client', color: 'bg-amber-50 text-amber-800 border-amber-200' };
      case DocumentTypes.customerDeliveryNote:
        return { label: 'Bon de Livraison', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
      case DocumentTypes.customerInvoice:
        return { label: 'Facture Client', color: 'bg-purple-50 text-purple-800 border-purple-200' };
      default:
        return { label: 'Document', color: 'bg-sand-50 text-sand-800 border-sand-200' };
    }
  };

  // Map doc status
  const getStatusBadge = (status: DocStatus) => {
    switch (status) {
      case DocStatus.Validated:
        return (
          <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Validé
          </Badge>
        );
      case DocStatus.Created:
        return (
          <Badge className="bg-blue-50 text-blue-800 border border-blue-200 font-semibold flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-blue-600" /> Créé
          </Badge>
        );
      case DocStatus.Deleted:
        return (
          <Badge className="bg-red-600 hover:bg-red-700 text-white font-medium flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Annulé
          </Badge>
        );
      default:
        return <Badge variant="secondary">Inconnu</Badge>;
    }
  };

  // Trigger browser print of document or use custom print wrapper if provided
  const handlePrint = () => {
    if (doc && onPrint) {
      onPrint(doc);
    } else {
      window.print();
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end">
        {/* Backdrop overlay */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/40 backdrop-blur-xs"
        />

        {/* Floating Sheet Panel */}
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="relative w-full max-w-4xl h-full bg-white shadow-2xl flex flex-col z-10 border-l border-sand-100"
        >
          {/* Header */}
          <div className="px-6 py-5 bg-corp-blue-950 text-white flex items-center justify-between border-b border-corp-blue-900">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <span className="text-xs uppercase font-bold tracking-widest text-sand-400">
                  {doc ? getDocTypeInfo(doc.type).label : 'Détails Document'}
                </span>
                {doc && getStatusBadge(doc.docstatus)}
                {doc &&
                  !doc.isdeleted &&
                  (doc.type === DocumentTypes.customerDeliveryNote ||
                    doc.type === DocumentTypes.customerInvoice) && (
                    <PaymentStatusBadge doc={doc} />
                  )}
              </div>
              <h2 className="text-2xl tracking-wide text-sand-100">
                {doc ? doc.docnumber || 'Brouillon' : 'Chargement...'}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {doc && (
                <>
                  <Button
                    onClick={async () => {
                      try {
                        const blob = await documentService.downloadPdf(doc.id);
                        const url = window.URL.createObjectURL(blob);
                        const link = document.createElement('a');
                        link.href = url;
                        link.setAttribute('download', `${doc.type === DocumentTypes.customerQuote ? 'Devis' : 'Document'}_${doc.docnumber || doc.id}.pdf`);
                        document.body.appendChild(link);
                        link.click();
                        link.parentNode?.removeChild(link);
                        window.URL.revokeObjectURL(url);
                        toast.success('Téléchargement du PDF commencé');
                      } catch {
                        toast.error('Erreur lors du téléchargement du PDF');
                      }
                    }}
                    variant="ghost"
                    className="text-sand-100 hover:bg-corp-blue-900 hover:text-white rounded-full text-xs font-semibold gap-1.5"
                  >
                    <Download className="w-4 h-4" /> PDF
                  </Button>
                  <Button
                    onClick={handlePrint}
                    variant="ghost"
                    className="text-sand-100 hover:bg-corp-blue-900 hover:text-white rounded-full text-xs font-semibold gap-1.5"
                  >
                    <Printer className="w-4 h-4" /> Imprimer
                  </Button>
                </>
              )}
              <Button
                onClick={onClose}
                variant="ghost"
                size="icon"
                className="text-sand-300 hover:bg-corp-blue-900 hover:text-white "
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-8 space-y-8 bg-[#fcfbfa]">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-64 space-y-4">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-corp-blue-600"></div>
                <p className="text-xs text-sand-400 font-bold uppercase tracking-widest">
                  Chargement des détails...
                </p>
              </div>
            ) : doc ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8"
              >
                {/* Related Documents Stepper Info */}
                {(doc.parentdocuments?.length || 0) > 0 || (doc.childdocuments?.length || 0) > 0 ? (
                  <Card className="bg-sand-50/50 border-sand-200/60 rounded-[16px] overflow-hidden">
                    <CardContent className="p-4 flex flex-wrap items-center gap-4 text-sm text-sand-700">
                      {doc.parentdocuments && doc.parentdocuments.length > 0 && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-sand-400 uppercase tracking-wider">
                            Généré depuis :
                          </span>
                          {doc.parentdocuments.map((parent: any) => (
                            <Badge
                              key={parent.id}
                              variant="outline"
                              onClick={() => onNavigateToRelated?.(parent.id)}
                              className="cursor-pointer border-sand-300 bg-white hover:bg-sand-100 transition-colors gap-1 text-xs"
                            >
                              {parent.docnumber} <ArrowRight className="w-3 h-3 text-sand-400" />
                            </Badge>
                          ))}
                        </div>
                      )}

                      {doc.childdocuments && doc.childdocuments.length > 0 && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-sand-400 uppercase tracking-wider">
                            Converti en :
                          </span>
                          {doc.childdocuments.map((child: any) => (
                            <Badge
                              key={child.id}
                              variant="outline"
                              onClick={() => onNavigateToRelated?.(child.id)}
                              className="cursor-pointer border-sand-300 bg-white hover:bg-sand-100 transition-colors gap-1 text-xs"
                            >
                              {child.docnumber}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ) : null}

                {/* Two-Column Core Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Client Info Card */}
                  <Card className="rounded-[20px] border-sand-200/80 shadow-xs bg-white">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center gap-2 text-corp-blue-800">
                        <User className="w-5 h-5 text-sand-500" />
                        <span className="font-bold text-lg">Informations Client</span>
                      </div>
                      <Separator className="bg-sand-100" />
                      <div className="space-y-3 text-sm">
                        <div className="flex justify-between">
                          <span className="text-sand-400">Raison Sociale / Nom:</span>
                          <span className="font-bold text-sand-900">
                            {getClientName(doc)}
                          </span>
                        </div>
                        {getClientAddress(doc) && (
                          <div className="flex justify-between">
                            <span className="text-sand-400">Adresse:</span>
                            <span className="font-medium text-sand-700">{getClientAddress(doc)}</span>
                          </div>
                        )}
                        {getTvaCode(doc) && (
                          <div className="flex justify-between">
                            <span className="text-sand-400">Matricule Fiscal / CIN:</span>
                            <span className="font-mono text-xs bg-sand-50 px-2 py-0.5 rounded text-sand-700 border border-sand-200/60">
                              {getTvaCode(doc)}
                            </span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Document Params Card */}
                  <Card className="rounded-[20px] border-sand-200/80 shadow-xs bg-white">
                    <CardContent className="p-6 space-y-4">
                      <div className="flex items-center gap-2 text-corp-blue-800">
                        <FileText className="w-5 h-5 text-sand-500" />
                        <span className="font-bold text-lg">Paramètres Transaction</span>
                      </div>
                      <Separator className="bg-sand-100" />
                      <div className="space-y-3 text-sm">
                        <div className="flex justify-between">
                          <span className="text-sand-400">Date d&apos;émission:</span>
                          <span className="font-medium text-sand-900 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-sand-400" />
                            {new Date(doc.creationdate!).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'long',
                              year: 'numeric'
                            })}
                          </span>
                        </div>
                        {doc.supplierReference && (
                          <div className="flex justify-between">
                            <span className="text-sand-400">Adresse de Livraison / Réf:</span>
                            <span className="font-mono font-bold text-sand-800">
                              {doc.supplierReference}
                            </span>
                          </div>
                        )}
                        {doc.sales_site && (
                          <div className="flex justify-between">
                            <span className="text-sand-400 shrink-0 mr-4">Dépôt / Site:</span>
                            <span className="font-medium text-sand-700 flex items-center justify-end text-right gap-1 line-clamp-2">
                              <Building className="w-3.5 h-3.5 text-sand-400 shrink-0" />
                              {doc.sales_site.gov} {doc.sales_site.address ? `- ${doc.sales_site.address}` : ''}
                            </span>
                          </div>
                        )}
                        {doc.transporter && (
                          <div className="flex justify-between">
                            <span className="text-sand-400">Transporteur:</span>
                            <span className="font-medium text-sand-700 flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5 text-sand-400" />
                              {doc.transporter.fullname}
                            </span>
                          </div>
                        )}
                        {doc.currency && (
                          <div className="flex justify-between">
                            <span className="text-sand-400">Devise de facturation:</span>
                            <span className="font-bold text-sand-800 uppercase">
                              {doc.currency} (Taux: {doc.exchangeRate || '1.000'})
                            </span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Items Grid Table */}
                <div className="space-y-3">
                  <h3 className="font-bold text-lg text-corp-blue-950 px-1">Lignes Articles</h3>
                  <div className="border border-sand-200/80 rounded-[20px] overflow-hidden bg-white shadow-xs">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="bg-sand-50/50 border-b border-sand-200 text-sand-400 font-bold uppercase text-xs tracking-wider">
                          <th className="px-6 py-4">Article</th>
                          <th className="px-4 py-4 text-right">Prix Unit HT</th>
                          <th className="px-4 py-4 text-center">Quantité</th>
                          <th className="px-4 py-4 text-right">Remise</th>
                          <th className="px-4 py-4 text-center">TVA</th>
                          <th className="px-6 py-4 text-right">Total TTC</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sand-100 text-sand-800">
                        {doc.merchandises?.map((row: any, index: number) => (
                          <tr key={index} className="hover:bg-sand-50/30 transition-colors">
                            <td className="px-6 py-4">
                              <div className="font-bold text-sand-900">{row.article?.description}</div>
                              <div className="text-xs text-sand-400 font-mono mt-0.5">
                                {row.article?.reference}
                              </div>
                              {/* Wood pieces allocation if wood article */}
                              {row.article?.iswood && row.lisoflengths && row.lisoflengths.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {row.lisoflengths.map((len: any, lIdx: number) => (
                                    <span
                                      key={lIdx}
                                      className="inline-flex text-[10px] font-mono px-2 py-0.5 bg-sand-100 text-sand-600 rounded-md border border-sand-200/60"
                                    >
                                      L:{len.length?.value || 'N/A'} × {len.nbpieces}pcs ({formatMoney(len.quantity, '')} M³)
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-4 text-right font-mono font-medium">
                              {formatMoney(row.unit_price_ht, doc.currency)}
                            </td>
                            <td className="px-4 py-4 text-center font-bold">
                              {row.article?.iswood ? (
                                <div className="space-y-0.5">
                                  <div>{formatMoney(row.quantity, '')} M³</div>
                                  <div className="text-[10px] text-sand-400 font-mono">
                                    {row.lisoflengths?.reduce((acc: number, curr: any) => acc + (curr.nbpieces || 0), 0) || 0} pcs
                                  </div>
                                </div>
                              ) : (
                                `${formatQuantity(row.quantity, row.article?.unit)} ${row.article?.unit || 'u'}`
                              )}
                            </td>
                            <td className="px-4 py-4 text-right text-sand-500 font-mono">
                              {row.discount_percentage > 0 ? (
                                <span className="inline-flex items-center text-xs text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
                                  <TrendingDown className="w-3 h-3 mr-0.5" /> -{row.discount_percentage}%
                                </span>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="px-4 py-4 text-center font-semibold text-sand-600 font-mono">
                              {String(row.article?.tva?.value || 19).replace('%', '').trim()}%
                            </td>
                            <td className="px-6 py-4 text-right font-bold text-sand-900 font-mono">
                              {formatMoney(row.cost_ttc, doc.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Financial Summary */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start pt-4">
                  {/* Notes & Commercial Conditions Section */}
                  <div className="md:col-span-6 space-y-4">
                    {/* Commercial Conditions & Validity for Quotes */}
                    {(doc.type === DocumentTypes.customerQuote || doc.validity_duration || doc.commercial_conditions) && (
                      <Card className="rounded-[20px] border-corp-blue-100 shadow-xs bg-corp-blue-50/40 p-5 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-corp-blue-600" />
                          <h4 className="text-xs font-bold text-corp-blue-950 uppercase tracking-wide">
                            Conditions commerciales
                          </h4>
                        </div>
                        <ul className="space-y-1.5 text-xs text-sand-800">
                          <li className="flex items-start gap-2">
                            <span className="text-corp-blue-600 font-bold">•</span>
                            <span className="font-semibold text-corp-blue-950">
                              {generateValiditySentence(doc.validity_duration || 15, doc.validity_unit || 'days')}
                            </span>
                          </li>
                          {(doc.commercial_conditions !== undefined && doc.commercial_conditions !== null
                            ? doc.commercial_conditions
                            : (doc.type === DocumentTypes.customerQuote ? 'Dans la limite du stock disponible.' : '')
                          )
                            .split('\n')
                            .map((l: string) => l.trim())
                            .filter((l: string) => l.length > 0 && l.toLowerCase() !== generateValiditySentence(doc.validity_duration || 15, doc.validity_unit || 'days').toLowerCase())
                            .map((condLine: string, idx: number) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="text-sand-400 font-bold">•</span>
                                <span>{condLine}</span>
                              </li>
                            ))}
                        </ul>
                      </Card>
                    )}

                    {doc.description && (
                      <Card className="rounded-[20px] border-sand-200/60 shadow-xs bg-white p-6">
                        <h4 className="text-sm font-medium text-sand-400 mb-2">
                          Notes / Observations
                        </h4>
                        <p className="text-sm text-sand-700 leading-relaxed font-sans">{doc.description}</p>
                      </Card>
                    )}
                  </div>

                  {/* Calculations Sheet */}
                  <div className="md:col-span-6 border border-sand-200/80 rounded-xl overflow-hidden bg-white shadow-xs p-6 space-y-4">
                    <h3 className="font-bold text-lg text-corp-blue-950 border-b border-sand-100 pb-2">
                      Détail Financier
                    </h3>
                    <div className="space-y-3">
                      <div className="flex justify-between text-sand-600">
                        <span>Total Brut HT:</span>
                        <span>{formatMoney(doc.total_ht_net_doc + doc.total_discount_doc || 0, doc.currency)}</span>
                      </div>
                      {doc.total_discount_doc > 0 && (
                        <div className="flex justify-between text-amber-700">
                          <span>Total Remise:</span>
                          <span>-{formatMoney(doc.total_discount_doc, doc.currency)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sand-950 font-bold border-b border-sand-50 pb-2">
                        <span>Net HT:</span>
                        <span>{formatMoney(doc.total_ht_net_doc || 0, doc.currency)}</span>
                      </div>
                      <div className="flex justify-between text-sand-600">
                        <span>TVA (Taxe sur la valeur ajoutée):</span>
                        <span>{formatMoney(doc.total_tva_doc || 0, doc.currency)}</span>
                      </div>
 
                      {/* Invoice Specific Taxes */}
                      {/* Invoice Specific Taxes */}
                      {doc.type === DocumentTypes.customerInvoice && (
                        <>
                          {stampAmount > 0 && (
                            <div className="flex justify-between text-sand-700">
                              <span>Timbre Fiscal:</span>
                              <span>+{formatMoney(stampAmount, doc.currency)}</span>
                            </div>
                          )}
                          {doc.holdingtax && doc.holdingtax.taxvalue > 0 && (
                            <div className="flex justify-between text-purple-800">
                              <span>Retenue à la source ({doc.holdingtax.taxpercentage}%):</span>
                              <span className="font-semibold">
                                -{formatMoney(doc.holdingtax.taxvalue, doc.currency)}
                              </span>
                            </div>
                          )}
                        </>
                      )}
 
                      <Separator className="bg-sand-200 mt-2" />
 
                      {/* Final Net Payable */}
                      <div className="flex justify-between items-center text-corp-blue-950 pt-2">
                        <span className="text-base font-bold">Net à Payer (TTC):</span>
                        <span className="text-2xl font-bold font-mono tabular-nums text-corp-blue-800">
                          {formatMoney(doc.total_net_payable || doc.total_net_ttc || 0, doc.currency)}
                        </span>
                      </div>

                      {/* Payment Status Summary for BL & Customer Invoices */}
                      {!doc.isdeleted &&
                        (doc.type === DocumentTypes.customerDeliveryNote ||
                          doc.type === DocumentTypes.customerInvoice) &&
                        (() => {
                          const payInfo = resolveDocumentPaymentDisplay(doc);
                          return (
                            <div className="mt-4 pt-4 border-t border-sand-200 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-corp-blue-950">
                                  <CreditCard className="w-4 h-4 text-corp-blue-600" />
                                  <span>Situation de Règlement</span>
                                </div>
                                <PaymentStatusBadge doc={doc} />
                              </div>

                              {payInfo.linkedInvoice && (
                                <div className="flex items-center justify-between text-xs bg-corp-blue-50/60 border border-corp-blue-100 rounded-lg px-3 py-2">
                                  <span className="text-corp-blue-900 font-medium inline-flex items-center gap-1.5">
                                    {payInfo.source === 'GROUPED_INVOICE' ? (
                                      <>
                                        <Layers className="w-3.5 h-3.5 text-corp-blue-600" />
                                        Facture groupée ({payInfo.linkedInvoice.linked_bl_count} BL)
                                      </>
                                    ) : (
                                      <>
                                        <FileText className="w-3.5 h-3.5 text-corp-blue-600" />
                                        Règlement via facture associée
                                      </>
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onNavigateToRelated?.(payInfo.linkedInvoice!.id)}
                                    className="font-mono font-bold text-corp-blue-700 hover:text-corp-blue-900 underline underline-offset-2 cursor-pointer"
                                  >
                                    {payInfo.linkedInvoice.docnumber}
                                  </button>
                                </div>
                              )}

                              <div className="space-y-1.5 text-sm">
                                {payInfo.source === 'GROUPED_INVOICE' && payInfo.linkedInvoice && (
                                  <div className="flex justify-between text-sand-600">
                                    <span>Net à payer (Facture groupée):</span>
                                    <span className="font-mono tabular-nums font-semibold">
                                      {formatMoney(payInfo.linkedInvoice.net_payable, doc.currency)}
                                    </span>
                                  </div>
                                )}
                                <div className="flex justify-between text-emerald-700 font-semibold">
                                  <span>
                                    {payInfo.source === 'GROUPED_INVOICE'
                                      ? 'Total Payé (Facture):'
                                      : 'Total Payé:'}
                                  </span>
                                  <span className="font-mono tabular-nums">
                                    {formatMoney(payInfo.paid, doc.currency)}
                                  </span>
                                </div>
                                {payInfo.creditNotes > 0.001 && (
                                  <div className="flex justify-between text-amber-700 font-semibold">
                                    <span>Avoirs appliqués:</span>
                                    <span className="font-mono tabular-nums">
                                      -{formatMoney(payInfo.creditNotes, doc.currency)}
                                    </span>
                                  </div>
                                )}
                                <div
                                  className={cn(
                                    'flex justify-between font-bold',
                                    payInfo.remaining <= 0.005 ? 'text-emerald-700' : 'text-rose-700'
                                  )}
                                >
                                  <span>
                                    {payInfo.source === 'GROUPED_INVOICE'
                                      ? 'Reste à payer (Facture):'
                                      : 'Reste à payer:'}
                                  </span>
                                  <span className="font-mono tabular-nums">
                                    {formatMoney(payInfo.remaining, doc.currency)}
                                  </span>
                                </div>
                              </div>

                              {payInfo.bouncedAmount > 0.001 && (
                                <div className="flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                  <span>
                                    Montant rejeté / impayé exclu du total payé :{' '}
                                    <strong className="font-mono tabular-nums">
                                      {formatMoney(payInfo.bouncedAmount, doc.currency)}
                                    </strong>
                                  </span>
                                </div>
                              )}

                              {payments.length > 0 && (
                                <div className="pt-2 border-t border-sand-100 space-y-1.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-sand-400">
                                    Règlements enregistrés ({payments.length})
                                  </span>
                                  <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                                    {payments.map((p) => {
                                      const isBounced =
                                        p.instrument?.bankSettlementStatus?.toUpperCase() === 'BOUNCED';
                                      return (
                                        <div
                                          key={p.paymentId || p.id}
                                          className={cn(
                                            'flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg border',
                                            isBounced
                                              ? 'bg-rose-50/60 border-rose-200 text-rose-800'
                                              : 'bg-sand-50/70 border-sand-100 text-sand-700'
                                          )}
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <Badge
                                              variant="outline"
                                              className="text-[9px] font-bold uppercase px-1.5 py-0 bg-white border-sand-200 text-sand-700"
                                            >
                                              {p.paymentMethod}
                                            </Badge>
                                            <span className="text-[11px] text-sand-500 font-mono tabular-nums">
                                              {p.paymentDate
                                                ? new Date(p.paymentDate).toLocaleDateString('fr-FR')
                                                : '—'}
                                            </span>
                                            {isBounced && (
                                              <Badge className="text-[8px] font-bold uppercase px-1.5 py-0 bg-rose-100 text-rose-800 border border-rose-200">
                                                Rejeté
                                              </Badge>
                                            )}
                                          </div>
                                          <span
                                            className={cn(
                                              'font-mono tabular-nums font-bold',
                                              isBounced ? 'line-through text-rose-600' : 'text-emerald-700'
                                            )}
                                          >
                                            {formatMoney(p.amount || 0, p.currency || doc.currency)}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : (
              <div className="text-center text-sand-400 py-12">Impossible de charger le document.</div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

