'use client';

import React, { useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Printer, FileText, LayoutTemplate, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useEnterprise } from '@/hooks/use-enterprise';
import { usePrintLocale } from '@/hooks/use-print-locale';
import { Document, DocumentTypes } from '@/types/document';
import { StockTransferInfo, StockTransferDetails } from '@/types/stock';
import { getStandardPrintStyles, getLightPrintStyles } from './print-styles';
import { QuoteStandard } from './quote-standard';
import { QuoteLight } from './quote-light';
import { DeliveryNoteStandard } from './delivery-note-standard';
import { DeliveryNoteLight } from './delivery-note-light';
import { InvoiceStandard } from './invoice-standard';
import { InvoiceLight } from './invoice-light';
import { PurchaseStandard } from './purchase-standard';
import { PurchaseLight } from './purchase-light';
import { StockTransferStandard } from './stock-transfer-standard';
import { StockTransferLight } from './stock-transfer-light';
import { LeaveStandard } from './leave-standard';
import { AdvanceStandard } from './advance-standard';
import { PayslipStandard } from './payslip-standard';
import { PayslipLight } from './payslip-light';
import { Person } from '@/types/team';
import { Leave, Payslip, Advance } from '@/types/hr';
import { AccountStatementStandard } from './account-statement-standard';
import { AccountStatement, Customer, Supplier } from '@/types/customer';
import { DocumentListStandard } from './document-list-standard';
import { BankStatementStandard } from './bank-statement-standard';
import { BankStatementLight } from './bank-statement-light';
import { CaisseRemiseStandard } from './caisse-remise-standard';
import { SupplierPaymentStandard } from './supplier-payment-standard';
import { BordereauVersementStandard } from './bordereau-versement-standard';
import { SupplierPaymentsListStandard } from './supplier-payments-list-standard';
import { DashboardPaymentDto, Payment } from '@/types/payment';
import { paymentService } from '@/services/components/payment.service';
import { getHalfA4PrintStyles, getDuplicatedBordereauPrintStyles, getStockInventoryPrintStyles } from './print-styles';
import { StockInventoryListStandard, StockInventoryFilterInfo } from './stock-inventory-list-standard';
import { StockCategoryGroup } from '@/types/stock';
import { CustomerReportStandard } from './customer-report-standard';
import { CustomersListStandard } from './customers-list-standard';
import { SupplierReportStandard } from './supplier-report-standard';
import { SuppliersListStandard } from './suppliers-list-standard';
import { getCustomerReportPrintStyles, getArticlesInventoryPrintStyles, getRegisteredInventoryPrintStyles, getProductionOrderPrintStyles, getProductionMonthlyPayrollPrintStyles } from './print-styles';
import { ArticlesInventoryStandard, ArticlesFilterInfo } from './articles-inventory-standard';
import { RegisteredInventoryStandard } from './registered-inventory-standard';
import { ProductionOrderStandard } from './production-order-standard';
import { ProductionMonthlyPayrollStandard, formatPayrollPeriodLabel } from './production-monthly-payroll-standard';
import { Article } from '@/types/article';
import { MonthlyEmployeePayableSummary, ProductionOrder } from '@/types/production';
import { PurchasedMerchandise } from '@/services/components/deep-search.service';

interface PrintVariantDialogProps {
  isOpen: boolean;
  onClose: () => void;
  document?: Document | null | undefined;
  transfer?: StockTransferInfo | null | undefined;
  transferDetails?: StockTransferDetails[] | null | undefined;
  employee?: Person | null | undefined;
  leave?: Leave | null | undefined;
  payslip?: Payslip | null | undefined;
  advance?: Advance | null | undefined;
  statement?: AccountStatement | null;
  counterpart?: Customer | Supplier | null;
  periodStart?: Date;
  periodEnd?: Date;
  statementType?: 'customer' | 'supplier';
  documentsList?: Document[];
  listTitle?: string;
  listContext?: 'sales' | 'purchases';
  bankStatement?: any;
  cashDeposits?: any[];
  bank?: any;
  statementMonth?: number;
  statementYear?: number;
  deposit?: any;
  caisseName?: string;
  userName?: string;
  supplierPayment?: any;
  bordereauInstruments?: any[];
  bordereauType?: 'CHEQUE' | 'TRAITE';
  counterpartType?: 'client' | 'supplier';
  bordereauNumber?: string;
  depositDate?: Date | string;
  supplierPaymentsList?: DashboardPaymentDto[];
  stockCategoryGroups?: StockCategoryGroup[];
  stockFilterInfo?: StockInventoryFilterInfo;
  customerReportData?: { customer: Customer; documents?: Document[]; purchasedMerchandise?: PurchasedMerchandise[] } | null;
  customersList?: Customer[] | null;
  customersFilterTitle?: string;
  suppliersList?: Supplier[] | null;
  supplierReportData?: { supplier: Supplier; documents?: Document[] } | null;
  suppliersFilterTitle?: string;
  articlesList?: Article[] | null;
  articlesStockMap?: Map<number, { total: number; breakdown: { siteName: string; quantity: number; unit: string }[] }>;
  articlesFilterInfo?: ArticlesFilterInfo;
  productionOrder?: ProductionOrder | null;
  monthlyPayrollSummary?: MonthlyEmployeePayableSummary | null;
  docType: 'bl' | 'quote' | 'invoice' | 'purchase' | 'purchase-order' | 'purchase-receipt' | 'purchase-invoice' | 'purchase-return' | 'transfer' | 'leave' | 'advance' | 'payslip' | 'customer-statement' | 'supplier-statement' | 'document-list' | 'bank-statement' | 'caisse-remise' | 'supplier-payment' | 'bordereau-versement' | 'supplier-payments-list' | 'stock-inventory' | 'customer-report' | 'customers-list' | 'suppliers-list' | 'supplier-report' | 'articles-inventory' | 'inventory' | 'registered-inventory' | 'production-order' | 'production-monthly-payroll' | null | undefined;
}

export function PrintVariantDialog({
  isOpen,
  onClose,
  document,
  transfer,
  transferDetails,
  employee,
  leave,
  payslip,
  advance,
  statement,
  counterpart,
  periodStart,
  periodEnd,
  statementType,
  documentsList,
  listTitle,
  listContext,
  bankStatement,
  cashDeposits,
  bank,
  statementMonth,
  statementYear,
  deposit,
  caisseName,
  userName,
  supplierPayment,
  bordereauInstruments,
  bordereauType,
  counterpartType,
  bordereauNumber,
  depositDate,
  supplierPaymentsList,
  stockCategoryGroups,
  stockFilterInfo,
  customerReportData,
  customersList,
  customersFilterTitle,
  suppliersList,
  supplierReportData,
  suppliersFilterTitle,
  articlesList,
  articlesStockMap,
  articlesFilterInfo,
  productionOrder,
  monthlyPayrollSummary,
  docType,
}: PrintVariantDialogProps) {
  const { data: enterprise, isLoading } = useEnterprise();
  const { data: printLocale } = usePrintLocale();
  const [printing, setPrinting] = useState(false);

  // Auto-trigger print for single-variant HR documents, statements, caisse-remise, supplier-payment, bordereau-versement, payslip, supplier-payments-list, stock-inventory, customer/supplier reports & lists, articles inventory, registered physical inventory, production orders, and production monthly payroll summary as soon as enterprise settings load
  React.useEffect(() => {
    if (isOpen && enterprise && !isLoading && !printing && 
       (docType === 'leave' || docType === 'advance' || docType === 'payslip' || docType === 'customer-statement' || docType === 'supplier-statement' || docType === 'document-list' || docType === 'caisse-remise' || docType === 'supplier-payment' || docType === 'bordereau-versement' || docType === 'supplier-payments-list' || docType === 'stock-inventory' || docType === 'customer-report' || docType === 'customers-list' || docType === 'suppliers-list' || docType === 'supplier-report' || docType === 'articles-inventory' || docType === 'inventory' || docType === 'registered-inventory' || docType === 'production-order' || docType === 'production-monthly-payroll')) {
      handlePrint('standard');
    }
  }, [isOpen, enterprise, isLoading, docType]);

  if (
    docType !== 'transfer' &&
    docType !== 'leave' &&
    docType !== 'advance' &&
    docType !== 'payslip' &&
    docType !== 'customer-statement' &&
    docType !== 'supplier-statement' &&
    docType !== 'document-list' &&
    docType !== 'bank-statement' &&
    docType !== 'caisse-remise' &&
    docType !== 'supplier-payment' &&
    docType !== 'bordereau-versement' &&
    docType !== 'supplier-payments-list' &&
    docType !== 'stock-inventory' &&
    docType !== 'customer-report' &&
    docType !== 'customers-list' &&
    docType !== 'suppliers-list' &&
    docType !== 'supplier-report' &&
    docType !== 'articles-inventory' &&
    docType !== 'inventory' &&
    docType !== 'registered-inventory' &&
    docType !== 'production-order' &&
    docType !== 'production-monthly-payroll' &&
    (!document || !docType)
  ) return null;
  if (docType === 'transfer' && !transfer) return null;
  if (docType === 'leave' && (!leave || !employee)) return null;
  if (docType === 'advance' && (!advance || !employee)) return null;
  if (docType === 'payslip' && (!payslip || !employee)) return null;
  if ((docType === 'customer-statement' || docType === 'supplier-statement') && (!statement || !counterpart || !periodStart || !periodEnd || !statementType)) return null;
  if (docType === 'document-list' && (!documentsList || !listTitle || !listContext)) return null;
  if (docType === 'bank-statement' && !bankStatement) return null;
  if (docType === 'caisse-remise' && !deposit) return null;
  if (docType === 'supplier-payment' && !supplierPayment) return null;
  if (docType === 'bordereau-versement' && (!bordereauInstruments || bordereauInstruments.length === 0)) return null;
  if (docType === 'supplier-payments-list' && !supplierPaymentsList) return null;
  if (docType === 'stock-inventory' && !stockCategoryGroups) return null;
  if (docType === 'customer-report' && !customerReportData?.customer) return null;
  if (docType === 'customers-list' && !customersList) return null;
  if (docType === 'supplier-report' && !supplierReportData?.supplier) return null;
  if (docType === 'suppliers-list' && !suppliersList) return null;
  if (docType === 'articles-inventory' && !articlesList) return null;
  if (docType === 'production-order' && !productionOrder) return null;
  if (docType === 'production-monthly-payroll' && !monthlyPayrollSummary) return null;

  /**
   * Executes the print flow by generating markup, injecting it into a hidden iframe,
   * applying the printer CSS, and invoking browser's print dialog.
   */
  const handlePrint = async (variant: 'standard' | 'light') => {
    if (!enterprise) return;

    setPrinting(true);
    try {
      // 1. Determine layout markup and CSS stylesheet based on document type and printer variant
      let contentHtml = '';
      let styleCss = '';
      let printDocNumber = '';

      if ((docType === 'quote' || (docType === 'bl' && document?.type === DocumentTypes.customerQuote)) && document) {
        printDocNumber = document.docnumber || '';
        styleCss = variant === 'standard' ? getStandardPrintStyles() : getLightPrintStyles();
        contentHtml = renderToStaticMarkup(
          variant === 'standard' ? (
            <QuoteStandard document={document} enterprise={enterprise} printLocale={printLocale} />
          ) : (
            <QuoteLight document={document} enterprise={enterprise} printLocale={printLocale} />
          )
        );
      } else if (docType === 'bl' && document) {
        printDocNumber = document.docnumber || '';
        styleCss = variant === 'standard' ? getStandardPrintStyles() : getLightPrintStyles();
        contentHtml = renderToStaticMarkup(
          variant === 'standard' ? (
            <DeliveryNoteStandard document={document} enterprise={enterprise} printLocale={printLocale} />
          ) : (
            <DeliveryNoteLight document={document} enterprise={enterprise} printLocale={printLocale} />
          )
        );
      } else if (docType === 'invoice' && document) {
        printDocNumber = document.docnumber || '';
        styleCss = variant === 'standard' ? getStandardPrintStyles() : getLightPrintStyles();
        // Fetch payments for this invoice before rendering
        let invoicePayments: Payment[] = [];
        try {
          invoicePayments = await paymentService.getByDocumentId(document.id);
        } catch {
          // Non-blocking: if payments fail to load, print without them
          invoicePayments = [];
        }
        contentHtml = renderToStaticMarkup(
          variant === 'standard' ? (
            <InvoiceStandard document={document} enterprise={enterprise} printLocale={printLocale} payments={invoicePayments} />
          ) : (
            <InvoiceLight document={document} enterprise={enterprise} printLocale={printLocale} payments={invoicePayments} />
          )
        );
      } else if (
        (docType === 'purchase' ||
          docType === 'purchase-order' ||
          docType === 'purchase-receipt' ||
          docType === 'purchase-invoice' ||
          docType === 'purchase-return') &&
        document
      ) {
        printDocNumber = document.docnumber || '';
        styleCss = variant === 'standard' ? getStandardPrintStyles() : getLightPrintStyles();
        contentHtml = renderToStaticMarkup(
          variant === 'standard' ? (
            <PurchaseStandard document={document} enterprise={enterprise} printLocale={printLocale} />
          ) : (
            <PurchaseLight document={document} enterprise={enterprise} printLocale={printLocale} />
          )
        );
      } else if (docType === 'transfer' && transfer) {
        printDocNumber = transfer.docSortie || '';
        styleCss = variant === 'standard' ? getStandardPrintStyles() : getLightPrintStyles();
        contentHtml = renderToStaticMarkup(
          variant === 'standard' ? (
            <StockTransferStandard transfer={transfer} details={transferDetails || []} enterprise={enterprise} printLocale={printLocale} />
          ) : (
            <StockTransferLight transfer={transfer} details={transferDetails || []} enterprise={enterprise} printLocale={printLocale} />
          )
        );
      } else if (docType === 'leave' && leave && employee) {
        printDocNumber = `CONGE-${employee.lastname}-${leave.id}`;
        styleCss = getStandardPrintStyles();
        contentHtml = renderToStaticMarkup(
          <LeaveStandard employee={employee} leave={leave} enterprise={enterprise} printLocale={printLocale} />
        );
      } else if (docType === 'advance' && advance && employee) {
        printDocNumber = `AVANCE-${employee.lastname}-${advance.id}`;
        styleCss = getStandardPrintStyles();
        contentHtml = renderToStaticMarkup(
          <AdvanceStandard employee={employee} advance={advance} enterprise={enterprise} printLocale={printLocale} />
        );
      } else if (docType === 'payslip' && payslip && employee) {
        printDocNumber = `BULLETIN-${employee.lastname}-${payslip.periodmonth}-${payslip.periodyear}`;
        styleCss = variant === 'standard' ? getStandardPrintStyles() : getLightPrintStyles();
        contentHtml = renderToStaticMarkup(
          variant === 'standard' ? (
            <PayslipStandard employee={employee} payslip={payslip} enterprise={enterprise} printLocale={printLocale} />
          ) : (
            <PayslipLight employee={employee} payslip={payslip} enterprise={enterprise} printLocale={printLocale} />
          )
        );
      } else if ((docType === 'customer-statement' || docType === 'supplier-statement') && statement && counterpart && periodStart && periodEnd && statementType) {
        // Use formatDate or simply format with date-fns since periodStart is a Date
        const { format } = require('date-fns');
        printDocNumber = `ETAT-COMPTE-${counterpart.name || counterpart.id}-${format(periodStart, 'dd-MM-yyyy')}-${format(periodEnd, 'dd-MM-yyyy')}`;
        const { getAccountStatementPrintStyles } = require('./print-styles');
        styleCss = getAccountStatementPrintStyles();
        contentHtml = renderToStaticMarkup(
          <AccountStatementStandard
            statement={statement}
            counterpart={counterpart}
            enterprise={enterprise}
            periodStart={periodStart}
            periodEnd={periodEnd}
            statementType={statementType}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'document-list' && documentsList && listTitle && listContext) {
        printDocNumber = `LISTE-${listTitle.replace(/\s+/g, '-').toUpperCase()}`;
        styleCss = getStandardPrintStyles();
        contentHtml = renderToStaticMarkup(
          <DocumentListStandard
            documentsList={documentsList}
            listTitle={listTitle}
            listContext={listContext}
            enterprise={enterprise}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'bank-statement' && bankStatement) {
        printDocNumber = `RAPPROCHEMENT-${bank?.designation || 'BANQUE'}-${statementMonth}-${statementYear}`;
        styleCss = variant === 'standard' ? getStandardPrintStyles() : getLightPrintStyles();
        contentHtml = renderToStaticMarkup(
          variant === 'standard' ? (
            <BankStatementStandard
              statement={bankStatement}
              cashDeposits={cashDeposits || []}
              bank={bank}
              month={statementMonth || 1}
              year={statementYear || new Date().getFullYear()}
              enterprise={enterprise}
              printLocale={printLocale}
            />
          ) : (
            <BankStatementLight
              statement={bankStatement}
              cashDeposits={cashDeposits || []}
              bank={bank}
              month={statementMonth || 1}
              year={statementYear || new Date().getFullYear()}
              enterprise={enterprise}
              printLocale={printLocale}
            />
          )
        );
      } else if (docType === 'caisse-remise' && deposit) {
        printDocNumber = `REMISE-CAISSE-${deposit.reference || deposit.id || Date.now()}`;
        styleCss = getHalfA4PrintStyles();
        contentHtml = renderToStaticMarkup(
          <CaisseRemiseStandard
            deposit={deposit}
            caisseName={caisseName}
            bank={bank}
            userName={userName}
            enterprise={enterprise}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'supplier-payment' && supplierPayment) {
        printDocNumber = `REGLEMENT-FOURNISSEUR-${supplierPayment.reference || supplierPayment.id || Date.now()}`;
        styleCss = getHalfA4PrintStyles();
        contentHtml = renderToStaticMarkup(
          <SupplierPaymentStandard
            payment={supplierPayment}
            enterprise={enterprise}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'bordereau-versement' && bordereauInstruments) {
        printDocNumber = `BORDEREAU-VERSEMENT-${bordereauType || 'CHEQUE'}-${bordereauNumber || Date.now()}`;
        styleCss = getDuplicatedBordereauPrintStyles();
        contentHtml = renderToStaticMarkup(
          <BordereauVersementStandard
            instruments={bordereauInstruments}
            bank={bank}
            bordereauType={bordereauType}
            counterpartType={counterpartType}
            bordereauNumber={bordereauNumber}
            depositDate={depositDate}
            enterprise={enterprise}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'supplier-payments-list' && supplierPaymentsList) {
        printDocNumber = `LISTE-REGLEMENTS-FOURNISSEURS`;
        styleCss = getStandardPrintStyles();
        contentHtml = renderToStaticMarkup(
          <SupplierPaymentsListStandard
            paymentsList={supplierPaymentsList}
            listTitle={listTitle || 'Règlements Fournisseurs'}
            enterprise={enterprise}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'stock-inventory' && stockCategoryGroups) {
        printDocNumber = `ETAT-STOCK-${new Date().toISOString().slice(0, 10)}`;
        styleCss = getStockInventoryPrintStyles();
        contentHtml = renderToStaticMarkup(
          <StockInventoryListStandard
            categoryGroups={stockCategoryGroups}
            enterprise={enterprise}
            filterInfo={stockFilterInfo}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'customer-report' && customerReportData?.customer) {
        printDocNumber = `RAPPORT-CLIENT-${customerReportData.customer.name || customerReportData.customer.id}-${new Date().toISOString().slice(0, 10)}`;
        styleCss = getCustomerReportPrintStyles();
        contentHtml = renderToStaticMarkup(
          <CustomerReportStandard
            customer={customerReportData.customer}
            documents={customerReportData.documents || []}
            purchasedMerchandise={customerReportData.purchasedMerchandise || []}
            enterprise={enterprise}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'customers-list' && customersList) {
        printDocNumber = `LISTE-CLIENTS-${new Date().toISOString().slice(0, 10)}`;
        styleCss = getCustomerReportPrintStyles();
        contentHtml = renderToStaticMarkup(
          <CustomersListStandard
            customersList={customersList}
            enterprise={enterprise}
            printLocale={printLocale}
            filterTitle={customersFilterTitle || 'Tous les clients'}
          />
        );
      } else if (docType === 'supplier-report' && supplierReportData?.supplier) {
        printDocNumber = `RAPPORT-FOURNISSEUR-${supplierReportData.supplier.name || supplierReportData.supplier.id}-${new Date().toISOString().slice(0, 10)}`;
        styleCss = getCustomerReportPrintStyles();
        contentHtml = renderToStaticMarkup(
          <SupplierReportStandard
            supplier={supplierReportData.supplier}
            documents={supplierReportData.documents || []}
            enterprise={enterprise}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'suppliers-list' && suppliersList) {
        printDocNumber = `LISTE-FOURNISSEURS-${new Date().toISOString().slice(0, 10)}`;
        styleCss = getCustomerReportPrintStyles();
        contentHtml = renderToStaticMarkup(
          <SuppliersListStandard
            suppliersList={suppliersList}
            enterprise={enterprise}
            printLocale={printLocale}
            filterTitle={suppliersFilterTitle || 'Tous les fournisseurs'}
          />
        );
      } else if (docType === 'articles-inventory' && articlesList) {
        printDocNumber = `ETAT-STOCK-ARTICLES-${new Date().toISOString().slice(0, 10)}`;
        styleCss = getArticlesInventoryPrintStyles();
        contentHtml = renderToStaticMarkup(
          <ArticlesInventoryStandard
            articlesList={articlesList}
            stockMap={articlesStockMap}
            enterprise={enterprise}
            filterInfo={articlesFilterInfo}
            printLocale={printLocale}
          />
        );
      } else if ((docType === 'inventory' || docType === 'registered-inventory') && document) {
        printDocNumber = document.docnumber || `INVENTAIRE-${document.id}`;
        styleCss = getRegisteredInventoryPrintStyles();
        contentHtml = renderToStaticMarkup(
          <RegisteredInventoryStandard
            document={document}
            enterprise={enterprise}
            printLocale={printLocale}
          />
        );
      } else if (docType === 'production-order' && productionOrder) {
        printDocNumber = productionOrder.reference || `OF-${productionOrder.id}`;
        styleCss = getProductionOrderPrintStyles(printDocNumber);
        contentHtml = renderToStaticMarkup(
          <ProductionOrderStandard
            order={productionOrder}
            enterprise={enterprise}
            generatedAt={new Date()}
          />
        );
      } else if (docType === 'production-monthly-payroll' && monthlyPayrollSummary) {
        const periodLabel = formatPayrollPeriodLabel(
          monthlyPayrollSummary.year,
          monthlyPayrollSummary.month
        );
        printDocNumber = `RECAP-REMUNERATIONS-${monthlyPayrollSummary.year}-${String(monthlyPayrollSummary.month).padStart(2, '0')}`;
        styleCss = getProductionMonthlyPayrollPrintStyles(periodLabel);
        contentHtml = renderToStaticMarkup(
          <ProductionMonthlyPayrollStandard
            summary={monthlyPayrollSummary}
            enterprise={enterprise}
            generatedAt={new Date()}
          />
        );
      }

      // 2. Create a temporary hidden iframe to isolate print styles from the main Next.js layout
      const iframe = window.document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      window.document.body.appendChild(iframe);

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) {
        throw new Error("Could not access iframe document context.");
      }

      const safeTitle = (printDocNumber || 'Document')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

      // 3. Write HTML document structure, injecting print CSS stylesheets in head
      doc.open();
      doc.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Imprimer - ${safeTitle}</title>
            <style>${styleCss}</style>
          </head>
          <body>
            ${contentHtml}
          </body>
        </html>
      `);
      doc.close();

      // NOTE: Wait briefly to ensure stylesheets are evaluated and fonts finish downloading.
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (e) {
          console.error(e);
        }
        
        // Cleanup the temporary DOM element.
        setTimeout(() => {
          window.document.body.removeChild(iframe);
        }, 1000);

        setPrinting(false);
        onClose();
      }, 500);

    } catch (error) {
      console.error('Printing failed:', error);
      setPrinting(false);
      onClose();
    }
  };

  const isAutoPrint = 
    docType === 'leave' || 
    docType === 'advance' || 
    docType === 'customer-statement' || 
    docType === 'supplier-statement' || 
    docType === 'document-list' ||
    docType === 'customer-report' ||
    docType === 'customers-list' ||
    docType === 'suppliers-list' ||
    docType === 'supplier-report' ||
    docType === 'articles-inventory' ||
    docType === 'stock-inventory' ||
    docType === 'inventory' ||
    docType === 'registered-inventory' ||
    docType === 'production-order' ||
    docType === 'production-monthly-payroll';

  if (isAutoPrint) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[480px] rounded-xl border border-sand-200 bg-white p-6 shadow-2xl">
        <DialogHeader className="space-y-2">
          <DialogTitle className="text-2xl font-bold text-corp-blue-950 flex items-center gap-2">
            <Printer className="w-5.5 h-5.5 text-corp-blue-800" />
            Impression Document
          </DialogTitle>
          <DialogDescription className="text-sm text-sand-500 font-medium">
            Choisissez le format d&apos;impression adapté à votre matériel. 
            Document N° <span className="font-mono font-bold text-corp-blue-900">
              {docType === 'transfer'
                ? (transfer?.docSortie || 'Brouillon')
                : docType === 'payslip'
                ? `Bulletin ${payslip?.periodmonth}/${payslip?.periodyear}`
                : docType === 'bank-statement'
                ? `Rapprochement ${bank?.designation || ''}`
                : (document?.docnumber || 'Brouillon')}
            </span>
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-corp-blue-800" />
            <p className="text-xs font-bold text-sand-400 uppercase tracking-widest">
              Chargement des paramètres entreprise...
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 pt-4">
            {/* Standard Laser Printer Option */}
            <button
              onClick={() => handlePrint('standard')}
              disabled={printing}
              className="flex items-start text-left gap-4 p-4 rounded-[16px] border border-sand-200 bg-white hover:bg-sand-50/50 hover:border-corp-blue-800/40 transition-all group"
            >
              <div className="p-2.5 rounded-xl bg-corp-blue-50 border border-corp-blue-100 text-corp-blue-800 group-hover:bg-corp-blue-100/50 transition-colors">
                <LayoutTemplate className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-corp-blue-950 group-hover:text-corp-blue-800 transition-colors">
                  Format Standard (Laser / A4)
                </h4>
                <p className="text-xs text-sand-400 font-medium leading-relaxed">
                  Mise en page complète avec logos, tableaux de taxes structurés, signature A4 et mentions légales. Idéal laser & jet d&apos;encre.
                </p>
              </div>
            </button>

            {/* Light Dot Matrix Option — auto-print types never reach the dialog, so no condition needed */}
            <button
              onClick={() => handlePrint('light')}
              disabled={printing}
              className="flex items-start text-left gap-4 p-4 rounded-[16px] border border-sand-200 bg-white hover:bg-sand-50/50 hover:border-corp-blue-800/40 transition-all group"
            >
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100 text-amber-800 group-hover:bg-amber-100/50 transition-colors">
                <FileText className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-corp-blue-950 group-hover:text-corp-blue-800 transition-colors">
                  Format Léger (Matricielle / Aiguilles)
                </h4>
                <p className="text-xs text-sand-400 font-medium leading-relaxed">
                  Style compact en police monospace. Supprime les bordures épaisses et illustrations pour optimiser le temps d&apos;impression et économiser le ruban.
                </p>
              </div>
            </button>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-4 border-t border-sand-100 mt-4">
          <Button
            variant="outline"
            onClick={onClose}
            className="border-sand-200 text-sand-600 font-bold hover:bg-sand-50"
            disabled={printing}
          >
            Annuler
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

