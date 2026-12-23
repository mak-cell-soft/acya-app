/**
 * Return standard A4 CSS print styles, based on the Angular `print-styles.util.ts`.
 * Focuses on maintaining layout integrity, borders, grids, and A4 print dimensions.
 */
export function getStandardPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&family=Outfit:wght@400;600;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', Arial, sans-serif;
      background: #fff !important;
      color: #000;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .print-container {
      width: 210mm;
      max-height: 297mm;
      overflow: hidden;
      margin: 0 auto;
      padding: 8mm 10mm;
      background: #fff !important;
      font-size: 9pt;
      color: #000;
    }

    .header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 10mm;
      margin-bottom: 8mm;
      padding-bottom: 5mm;
      border-bottom: 1px solid #000;
    }

    .company-info {
      text-align: left;
    }

    .company-name {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      margin: 0 0 2mm 0;
      color: #1a1a1a;
    }

    .company-details {
      font-size: 7pt;
      margin: 1mm 0;
      line-height: 1.3;
      color: #333;
    }

    .center-section {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 5mm;
    }

    .logo {
      padding: 4mm 10mm;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2px solid #000;
    }

    .logo-text {
      font-family: 'Outfit', sans-serif;
      font-size: 26pt;
      font-weight: 600; /* Choosing a not so bold character as requested by the user */
      margin: 0;
      letter-spacing: 5px;
      text-transform: uppercase;
      color: #000;
    }

    .location {
      text-align: center;
      font-weight: bold;
      font-size: 9pt;
      border: 1px solid #000;
      padding: 2.5mm 6mm;
    }

    .arabic-info {
      text-align: right;
      direction: rtl;
    }

    .arabic-text {
      font-size: 9.5pt;
      font-weight: bold;
      margin: 1mm 0;
    }

    .arabic-details {
      font-size: 7pt;
      margin: 1mm 0;
    }

    .original-label {
      font-size: 11pt;
      font-weight: bold;
      margin-top: 5mm;
      border: 2px solid #000;
      padding: 1.5mm 4mm;
      display: inline-block;
      text-align: center;
    }

    .document-header {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      gap: 8mm;
      margin-bottom: 4mm;
    }

    .document-title-section {
      text-align: center;
      border: 2px solid #000;
      padding: 4mm;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
    }

    .document-title {
      font-family: 'Outfit', sans-serif;
      font-size: 13pt;
      font-weight: bold;
      margin: 0;
      text-transform: uppercase;
    }

    .client-info {
      border: 1px solid #000;
      padding: 3mm;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .info-row {
      display: flex;
      gap: 3mm;
      margin-bottom: 1.5mm;
    }

    .info-row:last-child {
      margin-bottom: 0;
    }

    .info-row .label {
      font-weight: bold;
      min-width: 22mm;
    }

    .info-row .value {
      flex: 1;
    }

    .document-details {
      display: flex;
      justify-content: space-between;
      margin-bottom: 4mm;
      border-top: 1px solid #000;
      border-bottom: 1px solid #000;
      padding: 2mm 0;
    }

    .detail-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      flex: 1;
      border-right: 1px solid #000;
      padding: 1mm 2mm;
    }

    .detail-item:last-child {
      border-right: none;
    }

    .detail-label {
      font-size: 8pt;
      font-weight: bold;
      margin-bottom: 1mm;
    }

    .detail-value {
      font-size: 9.5pt;
      font-weight: bold;
    }

    .items-table-container {
      margin-bottom: 4mm;
    }

    .items-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #000;
    }

    .items-table th {
      border: 1px solid #000;
      padding: 2mm;
      font-size: 7.5pt;
      font-weight: bold;
      text-align: center;
      background-color: #fafafa !important;
    }

    .items-table td {
      border: 1px solid #000;
      padding: 1.5mm;
      font-size: 8pt;
      text-align: center;
    }

    .col-code { width: 8mm; }
    .col-designation { width: auto; text-align: left !important; }
    .col-unit { width: 15mm; white-space: nowrap; }
    .col-qty { width: 15mm; }
    .col-price { width: 18mm; }
    .col-tva { width: 10mm; }
    .col-rm { width: 10mm; }
    .col-total { width: 22mm; }

    .item-description {
      font-weight: 500;
    }

    .item-lengths-detail {
      font-size: 7pt;
      margin-top: 1mm;
      color: #444;
      display: flex;
      gap: 2mm;
    }

    .lengths-label {
      font-weight: bold;
    }

    .lengths-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 1.5mm;
    }

    .length-item {
      background: #f0f0f0;
      padding: 0.2mm 1mm;
      border-radius: 2px;
      font-family: monospace;
    }

    .empty-row td {
      height: 5mm;
      border-top: none;
      border-bottom: none;
    }

    .empty-row:last-child td {
      border-bottom: 1px solid #000;
    }

    .instructions-row td.instructions-cell {
      border: 1px solid #000 !important;
      padding: 2.5mm 3mm !important;
      font-size: 8pt !important;
      text-align: left !important;
      background-color: #fff;
      vertical-align: top;
    }

    .instructions-label {
      font-weight: bold;
      color: #000;
      margin-right: 1.5mm;
    }

    .instructions-value {
      font-weight: 500;
      color: #333;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .footer-section {
      display: grid;
      grid-template-columns: 1.8fr 1.2fr;
      gap: 3mm;
      margin-bottom: 2mm;
    }

    .tax-tables {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3mm;
    }

    .tax-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #000;
    }

    .tax-table th, .tax-table td {
      border: 1px solid #000;
      padding: 1.5mm;
      font-size: 7.5pt;
      text-align: center;
    }

    .tax-table th {
      font-size: 7pt;
      font-weight: bold;
      background-color: #fafafa !important;
    }

    .amount-words {
      grid-column: 1 / 2;
      border: 1px solid #000;
      padding: 2.5mm;
      margin-top: 2.5mm;
    }

    .words-label {
      font-size: 7pt;
      font-weight: bold;
      display: block;
      margin-bottom: 1.5mm;
    }

    .words-value {
      font-size: 8.5pt;
      font-weight: bold;
      line-height: 1.3;
    }

    .totals-column {
      grid-column: 2 / 3;
      grid-row: 1 / 3;
      display: flex;
      flex-direction: column;
      gap: 2mm;
    }

    .total-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 2mm 3mm;
      border: 1px solid #000;
    }

    .total-label {
      font-weight: bold;
      font-size: 8pt;
    }

    .total-value {
      font-size: 9pt;
      font-weight: bold;
      font-family: monospace;
    }

    .total-ttc {
      font-size: 9.5pt;
      padding: 2.5mm 3mm;
      border-width: 2px;
      background-color: #fafafa !important;
    }

    .total-net-payable {
      font-size: 10.5pt;
      padding: 3mm;
      border: 2px double #000;
      background-color: #f0f0f0 !important;
    }

    .payment-methods-section {
      margin-bottom: 2mm;
      border: 1px solid #ccc;
      border-radius: 1mm;
      overflow: hidden;
    }

    .payment-methods-title {
      font-size: 7pt;
      font-weight: bold;
      letter-spacing: 0.5px;
      padding: 2mm 3mm 1.5mm 3mm;
      background-color: #f5f5f5;
      border-bottom: 1px solid #ccc;
      text-transform: uppercase;
    }

    .payment-methods-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.5pt;
    }

    .payment-methods-table thead tr {
      background-color: #f9f9f9;
    }

    .payment-methods-table th {
      text-align: left;
      padding: 1.5mm 2.5mm;
      font-weight: bold;
      border-bottom: 1px solid #ccc;
      font-size: 7pt;
    }

    .payment-methods-table td {
      padding: 1.5mm 2.5mm;
      border-bottom: 1px solid #eee;
      vertical-align: middle;
    }

    .payment-methods-table tbody tr:last-child td {
      border-bottom: none;
    }

    .payment-methods-table .pm-method {
      font-weight: bold;
      font-size: 7pt;
      letter-spacing: 0.3px;
    }

    .payment-methods-table .pm-mono {
      font-family: 'Courier New', monospace;
      font-size: 7pt;
    }

    .payment-methods-table .pm-amount {
      text-align: right;
      font-family: 'Courier New', monospace;
      font-weight: bold;
      font-size: 7.5pt;
    }

    .signature-section {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 0;
      border: 1px solid #000;
      margin-bottom: 2mm;
    }

    .signature-box {
      border-right: 1px solid #000;
      padding: 1.5mm 2mm;
      min-height: 18mm;
      display: flex;
      flex-direction: column;
    }

    .signature-box:last-child {
      border-right: none;
    }

    .signature-label {
      font-size: 7pt;
      font-weight: bold;
      text-align: center;
      margin-bottom: 2mm;
    }

    .signature-area {
      flex: 1;
      min-height: 8mm;
    }

    .cin-label {
      font-size: 7pt;
      margin-top: auto;
    }

    .footer-legal {
      margin-top: 2mm;
      border-top: 1px dashed #ccc;
      padding-top: 2mm;
    }

    .legal-text {
      font-size: 6pt;
      margin: 0.8mm 0;
      line-height: 1.25;
      color: #444;
    }

    .agency-info {
      font-size: 6pt;
      margin: 1mm 0 0 0;
      text-align: center;
      font-weight: bold;
      color: #222;
    }

    .stamp-container {
      display: flex;
      justify-content: flex-end;
      margin-top: 4mm;
      margin-bottom: 2mm;
      page-break-inside: avoid;
    }

    .stamp-image {
      max-width: 50mm;
      max-height: 40mm;
      object-fit: contain;
      opacity: 0.9;
    }

    @media print {
      @page {
        size: A4 portrait;
        margin: 0;
      }
      body {
        margin: 0;
        padding: 0;
        background: #fff !important;
      }
      .print-container {
        padding: 8mm 10mm;
        max-height: 297mm;
        overflow: hidden;
        page-break-after: avoid;
      }
      * {
        page-break-inside: avoid;
      }
    }
  `;
}

/**
 * Return light print styles optimized for continuous-feed dot-matrix printers.
 * Features:
 * - Monospace layout (Courier New) for 80-column printing
 * - No background colors, graphics or heavy solids
 * - Minimalist borders (dashes and hyphens)
 * - Compact heights and narrow margins
 */
export function getLightPrintStyles(): string {
  return `
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Courier New', Courier, monospace;
      font-size: 9.5pt;
      background: #fff !important;
      color: #000;
      line-height: 1.2;
    }

    .print-container {
      width: 100%;
      max-width: 190mm; /* Narrower to fit standard dot-matrix roll */
      margin: 0 auto;
      padding: 5mm;
    }

    .separator {
      margin: 2mm 0;
      border-bottom: 1px dashed #000;
    }

    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 2mm;
    }

    .company-info {
      width: 60%;
    }

    .company-name {
      font-size: 11pt;
      font-weight: bold;
    }

    .company-details {
      font-size: 8pt;
      margin: 0.5mm 0;
    }

    .arabic-info {
      width: 40%;
      text-align: right;
      direction: rtl;
    }

    .arabic-text {
      font-size: 9pt;
      font-weight: bold;
    }

    .arabic-details {
      font-size: 7.5pt;
    }

    .document-type-header {
      text-align: center;
      font-size: 12pt;
      font-weight: bold;
      padding: 1mm;
      border: 1px dashed #000;
      margin: 2mm 0;
    }

    .meta-and-client {
      display: flex;
      justify-content: space-between;
      margin-bottom: 2mm;
      font-size: 9pt;
    }

    .meta-box {
      width: 45%;
    }

    .client-box {
      width: 50%;
      border-left: 1px dashed #000;
      padding-left: 3mm;
    }

    .info-row {
      margin-bottom: 1mm;
    }

    .info-label {
      font-weight: bold;
    }

    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 3mm 0;
    }

    .items-table th {
      border-top: 1px dashed #000;
      border-bottom: 1px dashed #000;
      padding: 1.5mm 1mm;
      font-size: 8.5pt;
      font-weight: bold;
      text-align: right;
    }

    .items-table th.col-designation,
    .items-table td.col-designation {
      text-align: left;
    }

    .items-table th.col-code,
    .items-table td.col-code {
      text-align: center;
    }

    .items-table td {
      padding: 1mm;
      font-size: 8.5pt;
      vertical-align: top;
      text-align: right;
    }

    .item-row {
      border-bottom: 1px dotted #ccc;
    }

    .col-code { width: 6%; }
    .col-designation { width: 42%; }
    .col-unit { width: 10%; text-align: center !important; white-space: nowrap; }
    .col-qty { width: 10%; }
    .col-price { width: 11%; }
    .col-tva { width: 6%; text-align: center !important; }
    .col-total { width: 15%; }

    .item-lengths-detail {
      font-size: 7.5pt;
      color: #333;
      margin-top: 0.5mm;
    }

    .lengths-wrap {
      display: inline-block;
    }

    .footer-section {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-top: 35mm;
    }

    .words-and-legal {
      width: 60%;
      font-size: 8pt;
    }

    .words-label {
      font-weight: bold;
      text-decoration: underline;
    }

    .words-value {
      font-weight: bold;
      margin-top: 1mm;
    }

    .totals-box {
      width: 38%;
      font-size: 9pt;
      border-top: 1px dashed #000;
      padding-top: 1mm;
    }

    .total-row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 1mm;
    }

    .total-row.highlight {
      font-weight: bold;
      border-top: 1px dotted #000;
      border-bottom: 1px dotted #000;
      padding: 0.5mm 0;
    }

    .total-row.payable {
      font-size: 10.5pt;
      font-weight: bold;
      border: 1px dashed #000;
      padding: 1mm;
      margin-top: 1mm;
    }

    .signatures {
      margin-top: 6mm;
      display: flex;
      justify-content: space-between;
      font-size: 8pt;
    }

    .sig-box {
      width: 18%;
      border: 1px dotted #000;
      padding: 1mm;
      height: 15mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .sig-label {
      font-weight: bold;
      text-align: center;
    }

    .footer-legal-light {
      margin-top: 4mm;
      font-size: 7pt;
      text-align: center;
      border-top: 1px dashed #000;
      padding-top: 1mm;
    }

    @media print {
      @page {
        margin: 5mm;
      }
      body {
        background: #fff !important;
      }
    }
  `;
}

/**
 * Return A4 styles optimized for Account Statements (État de Compte).
 */
export function getAccountStatementPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&family=Outfit:wght@400;600;800&display=swap');

    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Inter', Arial, sans-serif; background: #fff !important; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .print-container { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 10mm; font-size: 8pt; }
    .header { display: grid; grid-template-columns: 1fr auto 1fr; gap: 10mm; margin-bottom: 8mm; padding-bottom: 5mm; border-bottom: 1px solid #000; }
    .company-name { font-family: 'Outfit', sans-serif; font-size: 11pt; font-weight: 800; margin: 0 0 2mm 0; }
    .company-details { font-size: 7pt; margin: 1mm 0; line-height: 1.3; }
    .center-section { display: flex; flex-direction: column; align-items: center; gap: 5mm; }
    .logo { padding: 4mm 10mm; display: flex; align-items: center; justify-content: center; border: 2px solid #000; }
    .location { text-align: center; font-weight: bold; font-size: 9pt; border: 1px solid #000; padding: 2.5mm 6mm; }
    .arabic-info { text-align: right; direction: rtl; }
    .arabic-text { font-size: 9.5pt; font-weight: bold; margin: 1mm 0; }
    .arabic-details { font-size: 7pt; margin: 1mm 0; }
    .original-label { font-size: 11pt; font-weight: bold; margin-top: 5mm; border: 2px solid #000; padding: 1.5mm 4mm; display: inline-block; text-align: center; }
    .document-header { display: grid; grid-template-columns: 1.2fr 1fr; gap: 8mm; margin-bottom: 4mm; }
    .document-title-section { text-align: center; border: 2px solid #000; padding: 4mm; display: flex; flex-direction: column; justify-content: center; align-items: center; }
    .document-title { font-family: 'Outfit', sans-serif; font-size: 13pt; font-weight: bold; text-transform: uppercase; }
    .client-info { border: 1px solid #000; padding: 3mm; display: flex; flex-direction: column; justify-content: center; }
    .info-row { display: flex; gap: 3mm; margin-bottom: 1.5mm; }
    .info-row .label { font-weight: bold; min-width: 22mm; }
    .ledger-table { width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 4mm; }
    .ledger-table th { border: 1px solid #000; padding: 2mm; font-size: 7.5pt; font-weight: bold; text-align: center; background-color: #f0fdf4 !important; color: #064e3b; }
    .ledger-table td { border: 1px solid #000; padding: 1.5mm; font-size: 8pt; text-align: center; }
    .col-date { width: 15%; }
    .col-type { width: 20%; text-align: left !important; }
    .col-desc { width: 30%; text-align: left !important; }
    .col-debit, .col-credit, .col-balance { width: 11.6%; text-align: right !important; }
    .row-debit td { background-color: #fff1f2 !important; }
    .row-credit td { background-color: #ecfdf5 !important; }
    .empty-row td { height: 6mm; border-top: none; border-bottom: none; background-color: transparent !important; }
    .empty-row:last-child td { border-bottom: 1px solid #000; }
    .footer-legal { margin-top: 4mm; border-top: 1px dashed #ccc; padding-top: 2mm; text-align: center; }
    .legal-text { font-size: 6pt; margin: 0.8mm 0; line-height: 1.25; color: #444; }
    .agency-info { font-size: 6pt; margin: 1mm 0 0 0; font-weight: bold; color: #222; }
    @media print {
      @page { size: A4 portrait; margin: 0; }
      body { margin: 0; padding: 0; background: #fff !important; }
      .print-container { padding: 8mm; }
      thead { display: table-header-group; }
    }
  `;
}


/**
 * Returns CSS optimised for printing a Tunisian Lettre de Change (Bill of Exchange).
 * WHY:
 * 1. Printed on standard A4 paper in Portrait orientation (A4 portrait).
 * 2. Positioned at top-left (0,0) of the page so pre-printed Traite sheet aligned at the top margin fits exactly.
 * 3. Only the data text values (.print-value) are rendered; layout guides (.mock-element) are hidden in print media.
 */
export function getTraitePrintStyles(offsetX: number = 0, offsetY: number = 0): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap');

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: 'Inter', Arial, sans-serif;
      background: #fff;
      color: #000;
    }

    .traite-container {
      width: 176.5mm;
      height: 115.2mm;
      margin: 0;
      background: #fff;
      position: relative;
    }

    /* Screen replica style */
    .mock-element {
      font-family: 'Inter', sans-serif;
    }

    .print-value {
      position: absolute;
      font-family: 'Courier New', monospace;
      font-size: 10pt;
      font-weight: 700;
      color: #000;
      white-space: pre-wrap;
      line-height: 1.2;
    }

    @media print {
      /* WHY: Set page size to A4 Portrait with zero margin to fit physical feed */
      @page {
        size: A4 portrait;
        margin: 0;
      }
      html, body {
        margin: 0;
        padding: 0;
        width: 210mm;
        height: 297mm;
        background: transparent !important;
      }
      /* WHY: Position Traite container at top-left (start of A4 sheet) instead of center */
      .traite-container {
        width: 176.5mm !important;
        height: 115.2mm !important;
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        margin: 0 !important;
        background: transparent !important;
        transform: translate(${offsetX}mm, ${offsetY}mm) !important;
        transform-origin: top left !important;
      }
      /* Hide all helper elements of the layout */
      .mock-element {
        display: none !important;
      }
      /* Only values print */
      .print-value {
        color: #000 !important;
        visibility: visible !important;
        display: block !important;
      }
    }
  `;
}

/**
 * Return CSS print styles for 1/2 A4 portrait (A5 portrait).
 * Used for Remise de Caisse and Règlement Fournisseur.
 */
export function getHalfA4PrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@500;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A5 portrait;
      margin: 6mm;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', Arial, sans-serif;
      background: #fff !important;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .half-a4-container {
      width: 136mm;
      min-height: 198mm;
      margin: 0 auto;
      padding: 8mm;
      background: #fff !important;
      font-size: 8.5pt;
      color: #0f172a;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .half-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 4mm;
      margin-bottom: 5mm;
    }

    .half-title-badge {
      text-align: right;
    }

    .half-doc-title {
      font-family: 'Outfit', sans-serif;
      font-size: 13pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #0f172a;
    }

    .half-doc-ref {
      font-family: monospace;
      font-size: 9pt;
      font-weight: 700;
      color: #334155;
      margin-top: 2px;
    }

    .half-info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3mm;
      margin-bottom: 5mm;
    }

    .half-info-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      padding: 3mm;
    }

    .half-info-label {
      font-size: 7pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      margin-bottom: 2px;
    }

    .half-info-value {
      font-size: 8.5pt;
      font-weight: 600;
      color: #0f172a;
    }

    .half-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 5mm;
      font-size: 8pt;
    }

    .half-table th {
      background: #f1f5f9;
      color: #334155;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 7.5pt;
      padding: 2.5mm 3mm;
      border: 1px solid #cbd5e1;
      text-align: left;
    }

    .half-table td {
      padding: 2.5mm 3mm;
      border: 1px solid #cbd5e1;
      color: #0f172a;
    }

    .half-total-box {
      background: #f8fafc;
      border: 2px solid #0f172a;
      border-radius: 6px;
      padding: 4mm;
      margin-bottom: 5mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .half-total-words {
      font-size: 8pt;
      font-style: italic;
      color: #334155;
      margin-top: 2mm;
    }

    .half-signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10mm;
      margin-top: 6mm;
      padding-top: 4mm;
      border-top: 1px solid #e2e8f0;
    }

    .half-sig-box {
      text-align: center;
    }

    .half-sig-title {
      font-size: 7.5pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #475569;
      margin-bottom: 12mm;
    }

    @media print {
      body {
        background: transparent !important;
      }
      .half-a4-container {
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
        width: 100% !important;
      }
    }
  `;
}

/**
 * Return CSS print styles for Bordereau de Versement (Chèque & Traite)
 * Duplicated twice on a single A4 portrait page.
 */
export function getDuplicatedBordereauPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@500;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A4 portrait;
      margin: 6mm;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', Arial, sans-serif;
      background: #fff !important;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .a4-duplicated-page {
      width: 198mm;
      height: 284mm;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #fff;
    }

    .bordereau-copy-box {
      height: 136mm;
      border: 1px solid #94a3b8;
      border-radius: 6px;
      padding: 4mm 5mm;
      background: #fff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      font-size: 8pt;
    }

    .bordereau-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 3mm;
      margin-bottom: 3mm;
    }

    .bordereau-title {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #0f172a;
      letter-spacing: 0.3px;
    }

    .bordereau-bank-badge {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      padding: 2mm 3mm;
      border-radius: 4px;
      text-align: right;
    }

    .bordereau-bank-name {
      font-weight: 800;
      font-size: 9pt;
      color: #0f172a;
    }

    .bordereau-bank-code {
      font-family: monospace;
      font-size: 8pt;
      color: #475569;
    }

    .bordereau-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 3mm;
      font-size: 7.5pt;
    }

    .bordereau-table th {
      background: #f8fafc;
      color: #1e293b;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 7pt;
      padding: 2mm 2.5mm;
      border: 1px solid #cbd5e1;
      text-align: left;
    }

    .bordereau-table td {
      padding: 1.8mm 2.5mm;
      border: 1px solid #cbd5e1;
      color: #0f172a;
    }

    .bordereau-footer-grid {
      display: grid;
      grid-template-columns: 1.8fr 1fr;
      gap: 4mm;
      align-items: flex-start;
    }

    .bordereau-total-card {
      background: #f8fafc;
      border: 1.5px solid #0f172a;
      border-radius: 4px;
      padding: 2.5mm 3.5mm;
    }

    .bordereau-cut-line {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      margin: 2mm 0;
      font-size: 7.5pt;
      color: #64748b;
      font-weight: 700;
      letter-spacing: 2px;
      border-top: 1.5px dashed #94a3b8;
      padding-top: 2px;
    }

    @media print {
      body {
        background: transparent !important;
      }
      .a4-duplicated-page {
        width: 100% !important;
        height: 100% !important;
      }
    }
  `;
}

/**
 * Return CSS print styles for Stock Labels (A4 / 2 Labels per Page).
 */
export function getStockPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@500;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A4 portrait;
      margin: 5mm;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', Arial, sans-serif;
      background: #fff !important;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .stock-a4-page {
      width: 198mm;
      height: 284mm;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #fff;
    }

    .stock-label-box {
      height: 136mm;
      border: 2px solid #0f172a;
      border-radius: 8px;
      padding: 5mm 6mm;
      background: #fff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      font-size: 8.5pt;
      overflow: hidden;
    }

    .label-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 2.5mm;
      margin-bottom: 3mm;
    }

    .company-name-title {
      font-family: 'Outfit', sans-serif;
      font-size: 12pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #0f172a;
      letter-spacing: 0.5px;
    }

    .depot-subtitle {
      font-size: 7.5pt;
      color: #475569;
      margin-top: 1px;
    }

    .label-badge-box {
      text-align: right;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }

    .label-badge-title {
      background: #0f172a;
      color: #fff;
      font-size: 7pt;
      font-weight: 800;
      padding: 1.5px 6px;
      border-radius: 4px;
      letter-spacing: 0.5px;
    }

    .label-copy-tag {
      font-size: 7pt;
      font-weight: 700;
      color: #64748b;
      margin-top: 2px;
    }

    .main-stock-card {
      background: #f8fafc;
      border: 1.5px solid #cbd5e1;
      border-radius: 6px;
      padding: 3mm 4mm;
      margin-bottom: 3mm;
    }

    .stock-field-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2.5mm 4mm;
    }

    .stock-field-col {
      display: flex;
      flex-direction: column;
    }

    .stock-field-col.span-2 {
      grid-column: span 2;
    }

    .field-label {
      font-size: 6.5pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.5px;
      margin-bottom: 1px;
    }

    .field-value-ref {
      font-family: monospace;
      font-size: 11pt;
      font-weight: 800;
      color: #0f172a;
    }

    .field-value-desc {
      font-size: 9pt;
      font-weight: 600;
      color: #334155;
      line-height: 1.2;
    }

    .field-value-pack {
      font-family: monospace;
      font-size: 9.5pt;
      font-weight: 700;
      color: #0f172a;
    }

    .field-value-qty {
      font-family: monospace;
      font-size: 11pt;
      font-weight: 800;
      color: #059669;
    }

    .unit-tag {
      font-family: sans-serif;
      font-size: 8pt;
      font-weight: 600;
      color: #475569;
      margin-left: 2px;
    }

    .wood-details-block {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .wood-specs-bar {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 2mm;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 2mm 3mm;
      margin-bottom: 2.5mm;
    }

    .wood-spec-item {
      display: flex;
      flex-direction: column;
    }

    .spec-label {
      font-size: 6pt;
      font-weight: 800;
      color: #64748b;
      text-transform: uppercase;
    }

    .spec-val {
      font-size: 8.5pt;
      font-weight: 800;
      color: #0f172a;
    }

    .wood-lengths-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.5pt;
    }

    .wood-lengths-table th {
      background: #f8fafc;
      color: #334155;
      font-weight: 800;
      font-size: 6.5pt;
      text-transform: uppercase;
      padding: 1.5mm 2mm;
      border: 1px solid #cbd5e1;
      text-align: left;
    }

    .wood-lengths-table td {
      padding: 1.2mm 2mm;
      border: 1px solid #cbd5e1;
      color: #0f172a;
    }

    .sub-dim {
      font-size: 6.5pt;
      color: #64748b;
      margin-left: 4px;
    }
  `;
}

/**
 * Return CSS print styles for Stock Inventory & Categorized Stock Reports (Multi-page A4).
 */
export function getStockInventoryPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@500;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A4 portrait;
      margin: 8mm;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', Arial, sans-serif;
      background: #fff !important;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .print-container.stock-print-page {
      width: 100%;
      max-width: 194mm;
      margin: 0 auto;
      background: #fff !important;
      font-size: 8pt;
      color: #0f172a;
    }

    /* Enterprise Branding Header */
    .header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 6mm;
      margin-bottom: 4mm;
      padding-bottom: 3mm;
      border-bottom: 1.5px solid #0f172a;
    }

    .company-info {
      text-align: left;
    }

    .company-name {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      margin: 0 0 1.5mm 0;
      color: #0f172a;
    }

    .company-details {
      font-size: 6.8pt;
      margin: 0.8mm 0;
      line-height: 1.25;
      color: #334155;
    }

    .center-section {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3mm;
    }

    .logo {
      padding: 3mm 8mm;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2px solid #0f172a;
      background: #f8fafc;
    }

    .logo-text {
      font-family: 'Outfit', sans-serif;
      font-size: 16pt;
      font-weight: 700;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: #0f172a;
    }

    .location {
      text-align: center;
      font-weight: bold;
      font-size: 7.5pt;
      border: 1px solid #0f172a;
      padding: 1.5mm 5mm;
      background: #f1f5f9;
    }

    .arabic-info {
      text-align: right;
      direction: rtl;
    }

    .arabic-text {
      font-size: 8.5pt;
      font-weight: bold;
      margin: 0.8mm 0;
      color: #0f172a;
    }

    .arabic-details {
      font-size: 6.8pt;
      margin: 0.8mm 0;
      color: #334155;
    }

    .original-label {
      font-size: 8.5pt;
      font-weight: bold;
      border: 1.5px solid #0f172a;
      padding: 1mm 3mm;
      display: inline-block;
      text-align: center;
      background: #f8fafc;
    }

    /* Document Title Banner */
    .stock-doc-header {
      margin-bottom: 4mm;
    }

    .stock-title-box {
      border: 1.5px solid #0f172a;
      background: #f8fafc;
      padding: 2.5mm 4mm;
      border-radius: 4px;
    }

    .title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px dashed #cbd5e1;
      padding-bottom: 1.5mm;
      margin-bottom: 1.5mm;
    }

    .stock-title {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }

    .print-date-badge {
      font-size: 7pt;
      color: #475569;
      font-weight: 500;
    }

    .filter-description-box {
      font-size: 7pt;
      color: #334155;
    }

    .filter-label {
      font-weight: 700;
      color: #0f172a;
      text-transform: uppercase;
    }

    .filter-val {
      font-weight: 600;
      color: #b45309;
    }

    .filter-count {
      margin-left: 6px;
      font-style: italic;
      color: #64748b;
    }

    /* Summary KPI Grid */
    .stock-kpi-summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(32mm, 1fr));
      gap: 2mm;
      margin-bottom: 4mm;
      page-break-inside: avoid;
    }

    .kpi-card {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      border-radius: 3px;
      padding: 1.5mm 2.5mm;
      text-align: center;
    }

    .kpi-card.highlight {
      border-color: #f59e0b;
      background: #fffbeb;
    }

    .kpi-card.warning {
      border-color: #f97316;
      background: #fff7ed;
    }

    .kpi-card.danger {
      border-color: #ef4444;
      background: #fef2f2;
    }

    .kpi-label {
      font-size: 6pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.3px;
    }

    .kpi-value {
      font-family: 'Outfit', sans-serif;
      font-size: 9pt;
      font-weight: 800;
      color: #0f172a;
      margin-top: 0.5mm;
    }

    .kpi-unit {
      font-size: 6.5pt;
      font-weight: 600;
      color: #d97706;
    }

    /* Category Block & Items Table */
    .stock-categories-container {
      margin-bottom: 4mm;
    }

    .category-block {
      margin-bottom: 4.5mm;
      page-break-inside: auto;
    }

    .category-block-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f1f5f9;
      color: #0f172a;
      padding: 1.5mm 3mm;
      border: 1px solid #cbd5e1;
      border-bottom: 2px solid #94a3b8;
      border-top-left-radius: 3px;
      border-top-right-radius: 3px;
      page-break-inside: avoid;
      page-break-after: avoid;
    }

    .category-name-tag {
      display: flex;
      align-items: center;
      gap: 2mm;
    }

    .category-icon {
      color: #b45309;
      font-size: 8pt;
    }

    .category-name {
      font-family: 'Outfit', sans-serif;
      font-size: 8.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #0f172a;
    }

    .category-count {
      font-size: 6.5pt;
      color: #64748b;
      font-weight: 600;
    }

    .category-subtotals {
      display: flex;
      gap: 3mm;
    }

    .category-subtotal-badge {
      font-size: 7pt;
      color: #0f172a;
      background: #ffffff;
      padding: 0.5mm 2mm;
      border-radius: 2px;
      border: 1px solid #cbd5e1;
    }

    .category-subtotal-badge strong {
      color: #b45309;
    }

    .stock-items-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #cbd5e1;
      border-top: none;
      font-size: 7pt;
    }

    .stock-items-table thead {
      display: table-header-group;
    }

    .stock-items-table th {
      border: 1px solid #cbd5e1;
      border-top: none;
      background: #f8fafc;
      color: #334155;
      padding: 1.5mm 2mm;
      font-weight: 700;
      font-size: 6.5pt;
      text-transform: uppercase;
      text-align: left;
    }

    .stock-items-table td {
      border: 1px solid #e2e8f0;
      padding: 1.2mm 2mm;
      color: #1e293b;
      vertical-align: middle;
    }

    .stock-row {
      page-break-inside: avoid;
    }

    .stock-row:nth-child(even) {
      background: #fcfcfc;
    }

    .col-idx {
      text-align: center !important;
      color: #64748b;
      font-size: 6.5pt;
    }

    .col-package {
      color: #0f172a;
    }

    .col-ref {
      font-weight: 600;
    }

    .col-desc {
      text-align: left;
    }

    .desc-main {
      font-weight: 600;
      color: #0f172a;
    }

    .desc-dim {
      font-size: 6pt;
      color: #64748b;
      margin-top: 0.3mm;
    }

    .col-site {
      font-size: 6.5pt;
      color: #475569;
    }

    .col-min {
      text-align: right !important;
      font-size: 6.5pt;
      color: #64748b;
    }

    .col-qty {
      text-align: right !important;
      color: #0f172a;
      font-size: 7.5pt;
    }

    .qty-value {
      font-weight: 700;
    }

    .qty-unit {
      font-size: 6.2pt;
      font-weight: 600;
      color: #d97706;
    }

    .col-status {
      text-align: center !important;
    }

    .status-pill {
      display: inline-block;
      padding: 0.5mm 1.5mm;
      border-radius: 2px;
      font-size: 5.5pt;
      font-weight: 700;
      text-transform: uppercase;
    }

    .status-normal {
      background: #dcfce7;
      color: #15803d;
      border: 0.5px solid #86efac;
    }

    .status-alert {
      background: #ffedd5;
      color: #c2410c;
      border: 0.5px solid #fdba74;
    }

    .status-rupture {
      background: #fee2e2;
      color: #b91c1c;
      border: 0.5px solid #fca5a5;
    }

    .category-footer-row td {
      background: #f8fafc;
      border-top: 1.5px solid #0f172a;
      padding: 1.5mm 2mm;
      font-size: 7pt;
      color: #0f172a;
    }

    /* Grand Totals Panel */
    .stock-grand-totals-panel {
      border: 1.5px solid #0f172a;
      background: #f8fafc;
      padding: 2mm 3.5mm;
      border-radius: 3px;
      margin-bottom: 4mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
      page-break-inside: avoid;
    }

    .grand-title {
      font-family: 'Outfit', sans-serif;
      font-size: 8pt;
      font-weight: 800;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .grand-metrics {
      display: flex;
      gap: 5mm;
      align-items: center;
    }

    .grand-metric-item {
      font-size: 7pt;
    }

    .grand-metric-item .label {
      color: #475569;
      margin-right: 1.5mm;
    }

    .grand-metric-item .val {
      font-weight: 800;
      color: #0f172a;
    }

    .grand-metric-item .val.highlight {
      color: #b45309;
    }

    /* Footer Legal & Stamp Section */
    .stock-footer-section {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 4mm;
      padding-top: 2mm;
      border-top: 1px dashed #cbd5e1;
      page-break-inside: avoid;
    }

    .footer-notes {
      font-size: 6pt;
      color: #64748b;
      line-height: 1.3;
      max-width: 100mm;
    }

    .stamp-container {
      text-align: center;
    }

    .stamp-title {
      font-size: 6pt;
      font-weight: 700;
      color: #334155;
      margin-bottom: 1mm;
      text-transform: uppercase;
    }

    .stamp-image {
      max-width: 38mm;
      max-height: 24mm;
      object-fit: contain;
    }

    .signature-box {
      border: 1px dashed #94a3b8;
      padding: 2mm 5mm;
      width: 45mm;
      text-align: center;
    }

    .sig-title {
      font-size: 6pt;
      font-weight: 600;
      color: #475569;
      margin-bottom: 8mm;
    }

    .sig-line {
      border-top: 1px solid #0f172a;
    }

    .text-right { text-align: right !important; }
    .text-center { text-align: center !important; }
    .font-bold { font-weight: 700 !important; }
    .font-mono { font-family: monospace !important; }
    .text-muted { color: #94a3b8 !important; }

    @media print {
      body {
        background: #fff !important;
      }
      .print-container.stock-print-page {
        width: 100% !important;
        max-width: none !important;
        padding: 0 !important;
      }
      thead {
        display: table-header-group !important;
      }
      tr {
        page-break-inside: avoid !important;
      }
    }
  `;
}

/**
 * Return CSS print styles for Stock Purchase Cost & Valuation Reports (Multi-page A4).
 */
export function getStockPurchaseCostPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@500;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A4 portrait;
      margin: 8mm;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', Arial, sans-serif;
      background: #fff !important;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .print-container.cost-print-page {
      width: 100%;
      max-width: 194mm;
      margin: 0 auto;
      background: #fff !important;
      font-size: 8pt;
      color: #0f172a;
    }

    /* Enterprise Branding Header */
    .header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 6mm;
      margin-bottom: 4mm;
      padding-bottom: 3mm;
      border-bottom: 1.5px solid #0f172a;
    }

    .company-info {
      text-align: left;
    }

    .company-name {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      margin: 0 0 1.5mm 0;
      color: #0f172a;
    }

    .company-details {
      font-size: 6.8pt;
      margin: 0.8mm 0;
      line-height: 1.25;
      color: #334155;
    }

    .center-section {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3mm;
    }

    .logo {
      padding: 3mm 8mm;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2px solid #0f172a;
      background: #f8fafc;
    }

    .logo-text {
      font-family: 'Outfit', sans-serif;
      font-size: 16pt;
      font-weight: 700;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: #0f172a;
    }

    .location {
      text-align: center;
      font-weight: bold;
      font-size: 7.5pt;
      border: 1px solid #0f172a;
      padding: 1.5mm 5mm;
      background: #f1f5f9;
    }

    .arabic-info {
      text-align: right;
      direction: rtl;
    }

    .arabic-text {
      font-size: 8.5pt;
      font-weight: bold;
      margin: 0.8mm 0;
      color: #0f172a;
    }

    .arabic-details {
      font-size: 6.8pt;
      margin: 0.8mm 0;
      color: #334155;
    }

    .original-label {
      font-size: 8.5pt;
      font-weight: bold;
      border: 1.5px solid #0f172a;
      padding: 1mm 3mm;
      display: inline-block;
      text-align: center;
      background: #f8fafc;
    }

    /* Document Title Banner */
    .cost-doc-header {
      margin-bottom: 4mm;
    }

    .cost-title-box {
      border: 1.5px solid #0f172a;
      background: #f8fafc;
      padding: 2.5mm 4mm;
      border-radius: 4px;
    }

    .title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px dashed #cbd5e1;
      padding-bottom: 1.5mm;
      margin-bottom: 1.5mm;
    }

    .cost-title {
      font-family: 'Outfit', sans-serif;
      font-size: 10.5pt;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }

    .print-date-badge {
      font-size: 7pt;
      color: #475569;
      font-weight: 500;
    }

    .filter-description-box {
      font-size: 7pt;
      color: #334155;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 3px;
    }

    .filter-label {
      font-weight: 700;
      color: #0f172a;
      text-transform: uppercase;
    }

    .filter-val {
      font-weight: 600;
      color: #b45309;
    }

    .sep {
      margin: 0 4px;
      color: #cbd5e1;
    }

    .filter-count {
      margin-left: 6px;
      font-style: italic;
      color: #64748b;
    }

    /* Summary KPI Grid */
    .cost-kpi-summary-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 2.5mm;
      margin-bottom: 4mm;
      page-break-inside: avoid;
    }

    .kpi-card {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      border-radius: 3px;
      padding: 2mm 2.5mm;
      text-align: center;
    }

    .kpi-card.highlight-cmp {
      border-color: #f59e0b;
      background: #fffbeb;
    }

    .kpi-card.highlight-last {
      border-color: #3b82f6;
      background: #eff6ff;
    }

    .kpi-card.highlight-variance {
      border-color: #10b981;
      background: #ecfdf5;
    }

    .kpi-label {
      font-size: 6pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.3px;
    }

    .kpi-value {
      font-family: 'Outfit', sans-serif;
      font-size: 9pt;
      font-weight: 800;
      color: #0f172a;
      margin-top: 0.5mm;
    }

    .kpi-subtitle {
      font-size: 5.5pt;
      color: #64748b;
      margin-top: 0.5mm;
    }

    .kpi-currency {
      font-size: 6pt;
      font-weight: 600;
      color: #475569;
    }

    .kpi-quantities {
      margin-top: 0.5mm;
      font-size: 7.5pt;
      color: #0f172a;
    }

    .kpi-val-span small {
      font-size: 6pt;
      color: #64748b;
      text-transform: uppercase;
    }

    /* Main Table */
    .cost-items-table-container {
      margin-bottom: 4mm;
    }

    .cost-items-table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #0f172a;
      font-size: 7pt;
    }

    .cost-items-table thead {
      display: table-header-group;
    }

    .cost-items-table th {
      border: 1px solid #cbd5e1;
      border-bottom: 1.5px solid #0f172a;
      background: #f1f5f9;
      color: #0f172a;
      padding: 1.8mm 2mm;
      font-weight: 700;
      font-size: 6.5pt;
      text-transform: uppercase;
      text-align: left;
    }

    .cost-items-table td {
      border: 1px solid #e2e8f0;
      padding: 1.3mm 2mm;
      color: #1e293b;
      vertical-align: middle;
    }

    .cost-row {
      page-break-inside: avoid;
    }

    .cost-row:nth-child(even) {
      background: #fafafa;
    }

    .col-idx {
      text-align: center !important;
      color: #64748b;
      font-size: 6.5pt;
    }

    .col-ref {
      font-weight: 600;
      color: #0f172a;
    }

    .col-desc {
      text-align: left;
      font-weight: 500;
    }

    .col-qty {
      text-align: right !important;
      color: #0f172a;
    }

    .qty-unit {
      font-size: 6pt;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
    }

    .col-cmp-pu, .col-last-pu {
      text-align: right !important;
      color: #334155;
    }

    .col-cmp-val, .col-last-val {
      text-align: right !important;
    }

    .col-cmp-val {
      color: #b45309;
    }

    .col-last-val {
      color: #1d4ed8;
    }

    .bg-cmp-subtle {
      background-color: #fffbeb !important;
    }

    .bg-last-subtle {
      background-color: #eff6ff !important;
    }

    .cost-footer-row td {
      background: #f8fafc;
      border-top: 1.5px solid #0f172a;
      padding: 1.8mm 2mm;
      font-size: 7pt;
      color: #0f172a;
    }

    /* Footer Notes & Stamp */
    .cost-footer-section {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 4mm;
      padding-top: 2mm;
      border-top: 1px dashed #cbd5e1;
      page-break-inside: avoid;
    }

    .footer-notes {
      font-size: 6pt;
      color: #64748b;
      line-height: 1.35;
      max-width: 120mm;
    }

    .note-text {
      margin-bottom: 0.8mm;
    }

    .stamp-container {
      text-align: center;
    }

    .stamp-title {
      font-size: 6pt;
      font-weight: 700;
      color: #334155;
      margin-bottom: 1mm;
      text-transform: uppercase;
    }

    .stamp-image {
      max-width: 38mm;
      max-height: 24mm;
      object-fit: contain;
    }

    .signature-box {
      border: 1px dashed #94a3b8;
      padding: 2mm 5mm;
      width: 45mm;
      text-align: center;
    }

    .sig-title {
      font-size: 6pt;
      font-weight: 600;
      color: #475569;
      margin-bottom: 8mm;
    }

    .sig-line {
      border-top: 1px solid #0f172a;
    }

    .text-right { text-align: right !important; }
    .text-center { text-align: center !important; }
    .font-bold { font-weight: 700 !important; }
    .font-mono { font-family: monospace !important; }

    @media print {
      body {
        background: #fff !important;
      }
      .print-container.cost-print-page {
        width: 100% !important;
        max-width: none !important;
        padding: 0 !important;
      }
      thead {
        display: table-header-group !important;
      }
      tr {
        page-break-inside: avoid !important;
      }
    }
  `;
}

/**
 * Return CSS print styles for Customer Reports and Customer Lists (A4 multi-page).
 * Optimized for multi-page tables, clear typographic hierarchy, and Tunisian corporate styling.
 */
export function getCustomerReportPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@500;600;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #fff !important;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-size: 8pt;
      line-height: 1.35;
    }

    .customer-report-container,
    .customers-list-container {
      width: 100%;
      max-width: 200mm;
      margin: 0 auto;
      padding: 4mm 6mm;
      background: #fff;
    }

    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
    }

    .font-bold { font-weight: 700 !important; }
    .font-semibold { font-weight: 600 !important; }
    .font-medium { font-weight: 500 !important; }
    .text-right { text-align: right !important; }
    .text-center { text-align: center !important; }
    .text-corp-blue { color: #1e3a8a !important; }
    .text-danger { color: #dc2626 !important; }
    .text-success { color: #16a34a !important; }
    .text-muted { color: #64748b !important; }

    /* Corporate Tunisian Header */
    .report-header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 6mm;
      margin-bottom: 4mm;
      padding-bottom: 3mm;
      border-bottom: 1.5px solid #0f172a;
    }

    .company-info {
      text-align: left;
    }

    .company-name {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 1mm 0;
      letter-spacing: -0.2px;
    }

    .company-details {
      font-size: 6.8pt;
      color: #334155;
      line-height: 1.3;
      margin: 0.5mm 0;
    }

    .center-section {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2mm;
    }

    .logo-box {
      border: 1.5px solid #0f172a;
      padding: 2mm 6mm;
      text-align: center;
    }

    .logo-title {
      font-family: 'Outfit', sans-serif;
      font-size: 14pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 2px;
      margin: 0;
      color: #0f172a;
    }

    .location-tag {
      font-size: 7.5pt;
      font-weight: 700;
      border: 1px solid #0f172a;
      padding: 1mm 4mm;
      text-align: center;
    }

    .arabic-info {
      text-align: right;
      direction: rtl;
    }

    .arabic-text {
      font-size: 8.5pt;
      font-weight: 700;
      color: #0f172a;
      margin: 0.5mm 0;
    }

    .arabic-details {
      font-size: 6.8pt;
      color: #475569;
      margin: 0.5mm 0;
    }

    .report-arabic-badge {
      display: inline-block;
      border: 1px solid #0f172a;
      padding: 1mm 3mm;
      font-size: 8pt;
      font-weight: 700;
      margin-top: 1.5mm;
      background: #f8fafc;
    }

    /* Title Banner */
    .report-title-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border: 1.5px solid #0f172a;
      background: #f8fafc;
      padding: 2.5mm 4mm;
      margin-bottom: 3.5mm;
    }

    .title-text {
      font-family: 'Outfit', sans-serif;
      font-size: 12pt;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: #0f172a;
      margin: 0;
    }

    .subtitle-text {
      font-size: 7pt;
      color: #475569;
      margin-top: 0.5mm;
    }

    .person-type-badge {
      display: inline-block;
      background: #0f172a;
      color: #fff;
      font-size: 7.5pt;
      font-weight: 700;
      padding: 1mm 3mm;
      border-radius: 2px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    /* Customer Identification Grid */
    .customer-card-grid {
      display: grid;
      grid-template-columns: 1.2fr 1fr 1fr;
      gap: 3mm;
      margin-bottom: 3.5mm;
    }

    .card-column {
      border: 1px solid #cbd5e1;
      padding: 2.5mm 3mm;
      background: #fff;
    }

    .card-column.financial-column {
      background: #fcfcfc;
      border-color: #94a3b8;
    }

    .section-title {
      font-size: 7pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #1e3a8a;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 1mm;
      margin-bottom: 2mm;
    }

    .info-item {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 2mm;
      margin-bottom: 1.2mm;
      font-size: 7.2pt;
    }

    .info-label {
      color: #64748b;
      font-weight: 600;
      white-space: nowrap;
    }

    .info-value {
      color: #0f172a;
      text-align: right;
    }

    .notes-item {
      border-top: 1px dashed #e2e8f0;
      padding-top: 1mm;
      margin-top: 1.5mm;
    }

    /* KPI Summary Strip */
    .financial-kpi-strip {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      border: 1.5px solid #0f172a;
      margin-bottom: 4mm;
      background: #f8fafc;
    }

    .kpi-cell {
      padding: 2mm 1.5mm;
      text-align: center;
      border-right: 1px solid #cbd5e1;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .kpi-cell:last-child {
      border-right: none;
    }

    .kpi-cell.highlight-cell {
      background: #fef2f2;
    }

    .kpi-label {
      font-size: 5.8pt;
      font-weight: 800;
      color: #475569;
      letter-spacing: 0.3px;
      margin-bottom: 0.5mm;
    }

    .kpi-value {
      font-size: 9.5pt;
      font-weight: 800;
      color: #0f172a;
    }

    /* Sections and Tables */
    .report-section {
      margin-bottom: 4mm;
    }

    .report-section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5mm;
    }

    .section-heading {
      font-family: 'Outfit', sans-serif;
      font-size: 8.5pt;
      font-weight: 800;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }

    .section-badge {
      font-size: 6.8pt;
      font-weight: 700;
      color: #64748b;
      background: #f1f5f9;
      padding: 0.5mm 2.5mm;
      border-radius: 2px;
    }

    .report-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #0f172a;
      font-size: 7.2pt;
    }

    .report-table th {
      background-color: #f1f5f9 !important;
      border: 1px solid #0f172a;
      padding: 1.8mm 2mm;
      font-size: 6.8pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #0f172a;
      letter-spacing: 0.2px;
    }

    .report-table td {
      border: 1px solid #cbd5e1;
      padding: 1.4mm 2mm;
      vertical-align: middle;
      color: #0f172a;
    }

    .report-table tbody tr:nth-child(even) {
      background-color: #f8fafc;
    }

    .report-table tbody tr.row-avoir {
      background-color: #fff1f2 !important;
    }

    .table-totals-row td {
      background-color: #f1f5f9 !important;
      border-top: 1.5px solid #0f172a;
      border-bottom: 1.5px solid #0f172a;
      padding: 2mm;
      font-weight: 700;
    }

    .status-tag {
      display: inline-block;
      font-size: 6.2pt;
      font-weight: 700;
      padding: 0.3mm 2mm;
      border: 1px solid #cbd5e1;
      background: #fff;
      border-radius: 2px;
    }

    .empty-notice {
      border: 1px dashed #cbd5e1;
      padding: 6mm;
      text-align: center;
      background: #f8fafc;
    }

    .empty-text {
      color: #64748b;
      font-weight: 600;
      font-size: 8pt;
    }

    /* Certification Box */
    .certification-box {
      border: 1px solid #0f172a;
      background: #f8fafc;
      padding: 2.5mm 4mm;
      margin-top: 3mm;
      margin-bottom: 3mm;
      text-align: center;
    }

    .certification-text {
      font-size: 7pt;
      color: #475569;
      font-weight: 600;
    }

    .certification-words {
      font-size: 8.5pt;
      color: #0f172a;
      margin: 1mm 0;
    }

    .certification-sub {
      font-size: 6.8pt;
      color: #64748b;
    }

    /* Stamp and Signature */
    .stamp-container {
      display: flex;
      justify-content: flex-end;
      margin-top: 3mm;
      margin-bottom: 2mm;
      page-break-inside: avoid;
    }

    .stamp-image {
      max-width: 45mm;
      max-height: 35mm;
      object-fit: contain;
    }

    /* Footer Legal */
    .report-footer-legal {
      border-top: 1px dashed #94a3b8;
      padding-top: 2mm;
      margin-top: 4mm;
      text-align: center;
      page-break-inside: avoid;
    }

    .legal-title {
      font-size: 6.8pt;
      font-weight: 700;
      color: #334155;
    }

    .legal-address {
      font-size: 6.2pt;
      color: #64748b;
      margin: 0.5mm 0;
    }

    .legal-notice {
      font-size: 5.8pt;
      color: #94a3b8;
      font-style: italic;
    }

    .page-break-inside-avoid {
      page-break-inside: avoid !important;
    }

    @media print {
      @page {
        size: A4 portrait;
        margin: 8mm 6mm;
      }
      body {
        margin: 0;
        padding: 0;
        background: #fff !important;
      }
      .customer-report-container,
      .customers-list-container {
        padding: 0 !important;
        max-width: none !important;
        width: 100% !important;
      }
      thead {
        display: table-header-group !important;
      }
      tr {
        page-break-inside: avoid !important;
      }
    }
  `;
}

/**
 * Return CSS print styles for Articles Inventory Report (Multi-page A4 Landscape).
 * Designed for Tunisian corporate accounting standards with repeated table headers,
 * crystal clear contrast, and compact layout for up to 11 data columns.
 */
export function getArticlesInventoryPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@500;600;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #fff !important;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-size: 7.5pt;
      line-height: 1.3;
    }

    .articles-inventory-container {
      width: 100%;
      max-width: 285mm;
      margin: 0 auto;
      padding: 3mm 5mm;
      background: #fff;
    }

    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
    }

    .font-bold { font-weight: 700 !important; }
    .font-semibold { font-weight: 600 !important; }
    .font-medium { font-weight: 500 !important; }
    .text-right { text-align: right !important; }
    .text-center { text-align: center !important; }
    .text-left { text-align: left !important; }
    .text-corp-blue { color: #1e3a8a !important; }
    .text-danger { color: #dc2626 !important; }
    .text-warning { color: #b45309 !important; }
    .text-success { color: #16a34a !important; }
    .text-muted { color: #64748b !important; }

    /* Corporate Tunisian Header */
    .report-header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 6mm;
      margin-bottom: 3.5mm;
      padding-bottom: 2.5mm;
      border-bottom: 1.5px solid #0f172a;
    }

    .company-info {
      text-align: left;
    }

    .company-name {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 1mm 0;
      letter-spacing: -0.2px;
    }

    .company-details {
      font-size: 6.8pt;
      color: #334155;
      line-height: 1.25;
      margin: 0.4mm 0;
    }

    .center-section {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2mm;
    }

    .logo-box {
      border: 1.5px solid #0f172a;
      padding: 2mm 6mm;
      text-align: center;
    }

    .logo-title {
      font-family: 'Outfit', sans-serif;
      font-size: 14pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 2px;
      margin: 0;
      color: #0f172a;
    }

    .location-tag {
      font-size: 7.5pt;
      font-weight: 700;
      border: 1px solid #0f172a;
      padding: 1mm 4mm;
      text-align: center;
    }

    .arabic-info {
      text-align: right;
      direction: rtl;
    }

    .arabic-text {
      font-size: 8.5pt;
      font-weight: 700;
      color: #0f172a;
      margin: 0.4mm 0;
    }

    .arabic-details {
      font-size: 6.8pt;
      color: #475569;
      margin: 0.4mm 0;
    }

    .report-arabic-badge {
      display: inline-block;
      border: 1px solid #0f172a;
      padding: 1mm 3mm;
      font-size: 8pt;
      font-weight: 700;
      margin-top: 1.5mm;
      background: #f8fafc;
    }

    /* Document Title Banner */
    .report-title-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border: 1.5px solid #0f172a;
      background: #f8fafc;
      padding: 2mm 4mm;
      margin-bottom: 3mm;
    }

    .title-text {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: #0f172a;
      margin: 0;
    }

    .subtitle-text {
      font-size: 6.8pt;
      color: #475569;
      margin-top: 0.4mm;
    }

    .filter-badge-box {
      font-size: 7.2pt;
      color: #0f172a;
      background: #fff;
      border: 1px solid #cbd5e1;
      padding: 1mm 3mm;
      border-radius: 2px;
      max-width: 60%;
      text-align: right;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .filter-badge-label {
      color: #64748b;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 6.5pt;
      margin-right: 1mm;
    }

    /* KPI Summary Strip */
    .articles-kpi-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 2mm;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      padding: 1.8mm 3mm;
      margin-bottom: 3mm;
      align-items: center;
      justify-content: flex-start;
    }

    .kpi-cell {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 1.2mm 3mm;
      background: #fff;
      border: 1px solid #cbd5e1;
      border-radius: 2px;
      min-width: 28mm;
    }

    .kpi-cell.highlight-success { border-color: #bbf7d0; background: #f0fdf4; }
    .kpi-cell.highlight-warning { border-color: #fde68a; background: #fffbeb; }
    .kpi-cell.highlight-danger { border-color: #fecaca; background: #fef2f2; }
    .kpi-cell.highlight-unit { border-color: #bfdbfe; background: #eff6ff; }

    .kpi-label {
      font-size: 5.8pt;
      font-weight: 800;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      margin-bottom: 0.3mm;
    }

    .kpi-value {
      font-size: 9pt;
      font-weight: 800;
      color: #0f172a;
    }

    /* Table Section */
    .report-section {
      margin-bottom: 3.5mm;
    }

    .report-table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #0f172a;
      font-size: 6.8pt;
    }

    .report-table th {
      background-color: #f1f5f9 !important;
      border: 1px solid #0f172a;
      padding: 1.6mm 1.8mm;
      font-size: 6.3pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #0f172a;
      letter-spacing: 0.2px;
    }

    .report-table td {
      border: 1px solid #cbd5e1;
      padding: 1.2mm 1.8mm;
      vertical-align: middle;
      color: #0f172a;
      font-size: 6.8pt;
    }

    .report-table tbody tr:nth-child(even) {
      background-color: #f8fafc;
    }

    .table-totals-row td {
      background-color: #f1f5f9 !important;
      border-top: 1.5px solid #0f172a;
      border-bottom: 1.5px solid #0f172a;
      padding: 1.8mm;
      font-weight: 700;
    }

    .wood-spec {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 6.3pt;
      color: #1e293b;
    }

    .status-pill {
      display: inline-block;
      font-size: 5.8pt;
      font-weight: 800;
      padding: 0.3mm 2mm;
      border-radius: 2px;
      text-transform: uppercase;
      border: 1px solid transparent;
      white-space: nowrap;
    }

    .status-normal {
      background: #f0fdf4;
      color: #166534;
      border-color: #bbf7d0;
    }

    .status-alert {
      background: #fffbeb;
      color: #b45309;
      border-color: #fde68a;
    }

    .status-rupture {
      background: #fef2f2;
      color: #b91c1c;
      border-color: #fecaca;
    }

    .empty-cell {
      color: #64748b;
      font-weight: 600;
      font-size: 8pt;
    }

    /* Legal Footer */
    .report-footer-legal {
      border-top: 1px dashed #94a3b8;
      padding-top: 2mm;
      margin-top: 3.5mm;
      text-align: center;
      page-break-inside: avoid;
    }

    .legal-title {
      font-size: 6.5pt;
      font-weight: 700;
      color: #334155;
    }

    .legal-address {
      font-size: 6pt;
      color: #64748b;
      margin: 0.4mm 0;
    }

    .legal-notice {
      font-size: 5.5pt;
      color: #94a3b8;
      font-style: italic;
    }

    @media print {
      @page {
        size: A4 landscape;
        margin: 6mm 6mm;
      }
      body {
        margin: 0;
        padding: 0;
        background: #fff !important;
      }
      .articles-inventory-container {
        padding: 0 !important;
        max-width: none !important;
        width: 100% !important;
      }
      thead {
        display: table-header-group !important;
      }
      tr {
        page-break-inside: avoid !important;
      }
    }
  `;
}

/**
 * Return CSS print styles specifically designed for individual registered physical inventory documents.
 * Formats A4 Portrait with corporate header, status badges, counted merchandise table, and formal signature blocks.
 */
export function getRegisteredInventoryPrintStyles(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@500;600;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A4 portrait;
      margin: 8mm;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #fff !important;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-size: 7.5pt;
      line-height: 1.3;
    }

    .print-container.registered-inventory-print-page {
      width: 100%;
      max-width: 194mm;
      margin: 0 auto;
      background: #fff !important;
      font-size: 7.5pt;
      color: #0f172a;
    }

    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
    }

    .font-bold { font-weight: 700 !important; }
    .font-semibold { font-weight: 600 !important; }
    .font-medium { font-weight: 500 !important; }
    .text-right { text-align: right !important; }
    .text-center { text-align: center !important; }
    .text-left { text-align: left !important; }
    .text-corp-blue { color: #1e3a8a !important; }
    .text-muted { color: #64748b !important; }

    /* 1. Header Section */
    .header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 6mm;
      margin-bottom: 4mm;
      padding-bottom: 3mm;
      border-bottom: 1.5px solid #0f172a;
    }

    .company-info {
      text-align: left;
    }

    .company-name {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      margin: 0 0 1.5mm 0;
      color: #0f172a;
      letter-spacing: -0.2px;
    }

    .company-details {
      font-size: 6.8pt;
      margin: 0.8mm 0;
      line-height: 1.25;
      color: #334155;
    }

    .center-section {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2.5mm;
    }

    .logo {
      padding: 2.5mm 8mm;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1.8px solid #0f172a;
      background: #f8fafc;
    }

    .logo-text {
      font-family: 'Outfit', sans-serif;
      font-size: 15pt;
      font-weight: 700;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: #0f172a;
      margin: 0;
    }

    .location {
      text-align: center;
      font-weight: bold;
      font-size: 7.5pt;
      border: 1px solid #0f172a;
      padding: 1.2mm 4mm;
      background: #f1f5f9;
    }

    .arabic-info {
      text-align: right;
      direction: rtl;
    }

    .arabic-text {
      font-size: 8.5pt;
      font-weight: bold;
      margin: 0.8mm 0;
      color: #0f172a;
    }

    .arabic-details {
      font-size: 6.8pt;
      margin: 0.8mm 0;
      color: #334155;
    }

    .original-label {
      font-size: 8pt;
      font-weight: bold;
      border: 1.5px solid #0f172a;
      padding: 1mm 3mm;
      display: inline-block;
      text-align: center;
      background: #f8fafc;
      margin-top: 1mm;
    }

    /* 2. Document Title Banner */
    .inventory-doc-header {
      margin-bottom: 3.5mm;
    }

    .inventory-title-box {
      border: 1.5px solid #0f172a;
      background: #f8fafc;
      padding: 2.5mm 4mm;
      border-radius: 4px;
    }

    .title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px dashed #cbd5e1;
      padding-bottom: 2mm;
      margin-bottom: 2mm;
    }

    .inventory-title {
      font-family: 'Outfit', sans-serif;
      font-size: 11pt;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      margin: 0;
    }

    .status-badge-validated {
      font-size: 7pt;
      font-weight: 800;
      background: #dcfce7;
      color: #166534;
      border: 1px solid #86efac;
      padding: 1mm 3mm;
      border-radius: 3px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .status-badge-pending {
      font-size: 7pt;
      font-weight: 800;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
      padding: 1mm 3mm;
      border-radius: 3px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .inventory-metadata-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 2mm 4mm;
      font-size: 7pt;
    }

    .meta-item {
      display: flex;
      flex-direction: column;
      gap: 0.5mm;
    }

    .meta-item.full-width {
      grid-column: 1 / -1;
      flex-direction: row;
      gap: 2mm;
      padding-top: 1mm;
      border-top: 1px dotted #e2e8f0;
    }

    .meta-label {
      font-size: 6.5pt;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
    }

    .meta-value {
      color: #0f172a;
    }

    /* 3. KPI Grid */
    .inventory-kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(28mm, 1fr));
      gap: 2mm;
      margin-bottom: 3.5mm;
      page-break-inside: avoid;
    }

    .kpi-card {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      border-radius: 3px;
      padding: 1.5mm 2.5mm;
      text-align: center;
    }

    .kpi-card.highlight {
      border-color: #1e3a8a;
      background: #eff6ff;
    }

    .kpi-label {
      font-size: 6pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.3px;
    }

    .kpi-value {
      font-family: 'Outfit', sans-serif;
      font-size: 9.5pt;
      font-weight: 800;
      color: #0f172a;
      margin-top: 0.5mm;
    }

    .kpi-unit {
      font-size: 6.5pt;
      font-weight: 600;
      color: #1e3a8a;
    }

    /* 4. Table */
    .inventory-table-container {
      margin-bottom: 4mm;
    }

    .inventory-items-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #cbd5e1;
      font-size: 7pt;
    }

    .inventory-items-table thead tr {
      background: #0f172a;
      color: #ffffff;
    }

    .inventory-items-table th {
      padding: 2mm 2.5mm;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 6.5pt;
      letter-spacing: 0.4px;
      border: 1px solid #1e293b;
      text-align: left;
    }

    .inventory-items-table th.text-right {
      text-align: right;
    }

    .inventory-items-table td {
      padding: 1.8mm 2.5mm;
      border: 1px solid #cbd5e1;
      vertical-align: middle;
    }

    .inventory-items-table tr.row-alt {
      background: #f8fafc;
    }

    .inventory-items-table tr {
      page-break-inside: avoid;
    }

    .th-index { width: 5%; text-align: center; }
    .td-index { text-align: center; color: #64748b; font-size: 6.5pt; }

    .th-ref { width: 15%; }
    .th-designation { width: 33%; }
    .th-package { width: 14%; }
    .th-details { width: 15%; }
    .th-unit { width: 6%; text-align: center; }
    .td-unit { text-align: center; }
    .th-quantity { width: 12%; }

    .art-desc {
      color: #0f172a;
      line-height: 1.2;
    }

    .wood-spec-pill {
      display: inline-block;
      font-size: 6pt;
      font-weight: 600;
      color: #b45309;
      background: #fef3c7;
      padding: 0.3mm 1.5mm;
      border-radius: 2px;
      margin-top: 0.8mm;
    }

    .lengths-badge-list {
      font-size: 6pt;
      color: #1e3a8a;
      font-weight: 500;
    }

    .td-empty {
      text-align: center;
      padding: 6mm;
      font-style: italic;
      color: #64748b;
    }

    /* 5. Signatures */
    .inventory-signatures-section {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4mm;
      margin-top: 5mm;
      page-break-inside: avoid;
    }

    .signature-box {
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 2.5mm;
      background: #f8fafc;
      text-align: center;
      min-height: 24mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .sign-title {
      font-size: 7pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #0f172a;
    }

    .sign-sub {
      font-size: 6pt;
      color: #64748b;
      margin-top: 0.5mm;
    }

    .sign-space {
      flex: 1;
      min-height: 10mm;
    }

    .sign-mention {
      font-size: 5.8pt;
      color: #94a3b8;
      border-top: 1px dashed #cbd5e1;
      padding-top: 1mm;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }

    /* 6. Footer */
    .inventory-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #cbd5e1;
      padding-top: 2mm;
      margin-top: 4mm;
      font-size: 6pt;
      color: #64748b;
      page-break-inside: avoid;
    }

    @media print {
      @page {
        size: A4 portrait;
        margin: 8mm;
      }
      body {
        margin: 0;
        padding: 0;
        background: #fff !important;
      }
      .print-container.registered-inventory-print-page {
        padding: 0 !important;
        max-width: none !important;
        width: 100% !important;
      }
      thead {
        display: table-header-group !important;
      }
      tr {
        page-break-inside: avoid !important;
      }
    }
  `;
}

export function getProductionOrderPrintStyles(reference?: string): string {
  const safeRef = (reference || '').replace(/["\\]/g, '').slice(0, 60);
  const leftFooterContent = safeRef
    ? `"ORDRE DE FABRICATION — ${safeRef}"`
    : '"ORDRE DE FABRICATION"';

  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@600;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A4 portrait;
      margin: 10mm 10mm 14mm 10mm;
      @bottom-left {
        content: ${leftFooterContent};
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 6.5pt;
        color: #64748b;
      }
      @bottom-right {
        content: "Page " counter(page) " / " counter(pages);
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 6.5pt;
        font-weight: 600;
        color: #334155;
      }
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #fff !important;
      color: #1E293B;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-size: 8pt;
      line-height: 1.35;
    }

    .print-container.production-order-print-page {
      width: 100%;
      max-width: 190mm;
      margin: 0 auto;
      background: #fff !important;
      color: #1E293B;
    }

    .po-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
    }

    .po-bold { font-weight: 700; }
    .po-small { font-size: 7.2pt; }
    .po-muted-small { font-size: 6.6pt; color: #64748B; margin-top: 0.6mm; }
    .po-text-right { text-align: right; }
    .po-text-center { text-align: center; }

    /* 1. Header */
    .po-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 6mm;
      padding-bottom: 4mm;
      margin-bottom: 4mm;
      background: #FFFFFF;
      border-bottom: 1.5px solid #2563EB;
    }

    .po-company-block {
      flex: 1;
      min-width: 0;
    }

    .po-brand-row {
      display: flex;
      align-items: center;
      gap: 3mm;
      margin-bottom: 1.5mm;
    }

    .po-company-logo {
      max-height: 13mm;
      max-width: 32mm;
      object-fit: contain;
    }

    .po-logo-emblem {
      width: 11mm;
      height: 11mm;
      border-radius: 2.5mm;
      background: #EFF6FF;
      color: #1E3A8A;
      border: 1.5px solid #BFDBFE;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Outfit', sans-serif;
      font-weight: 800;
      font-size: 10pt;
      letter-spacing: 0.5px;
      flex-shrink: 0;
    }

    .po-company-name {
      font-family: 'Outfit', sans-serif;
      font-size: 12.5pt;
      font-weight: 800;
      color: #1E293B;
      line-height: 1.15;
    }

    .po-company-meta {
      font-size: 7pt;
      color: #475569;
      line-height: 1.3;
    }

    .po-doc-identity {
      text-align: right;
      border: 1px solid #CBD5E1;
      border-top: 2.5px solid #2563EB;
      border-radius: 4px;
      padding: 2.5mm 3.5mm;
      background: #F8FAFC;
      min-width: 64mm;
    }

    .po-doc-kicker {
      font-size: 6.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: #64748B;
    }

    .po-doc-title {
      font-family: 'Outfit', sans-serif;
      font-size: 11.5pt;
      font-weight: 800;
      color: #1E293B;
      letter-spacing: 0.3px;
      margin-top: 0.5mm;
    }

    .po-doc-ref {
      font-size: 9.5pt;
      font-weight: 700;
      color: #2563EB;
      margin-top: 1mm;
    }

    .po-doc-status-wrap {
      margin-top: 1.5mm;
    }

    .po-status-badge {
      display: inline-block;
      padding: 0.7mm 2.2mm;
      border-radius: 999px;
      font-size: 6.8pt;
      font-weight: 700;
      border: 1px solid #CBD5E1;
    }

    .po-badge-planned { background: #F1F5F9; color: #334155; border-color: #CBD5E1; }
    .po-badge-inprogress { background: #EFF6FF; color: #1D4ED8; border-color: #BFDBFE; }
    .po-badge-completed { background: #FFFBEB; color: #D97706; border-color: #FDE68A; }
    .po-badge-validated { background: #ECFDF5; color: #059669; border-color: #A7F3D0; }
    .po-badge-cancelled { background: #FEF2F2; color: #DC2626; border-color: #FECACA; }

    .po-doc-date {
      font-size: 6.5pt;
      color: #64748B;
      margin-top: 1.5mm;
    }

    /* Sections */
    .po-section {
      margin-bottom: 4mm;
    }

    .po-section-title {
      font-size: 7.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #1E293B;
      background: #EFF6FF;
      border-left: 2.5px solid #2563EB;
      border-bottom: 1px solid #BFDBFE;
      border-radius: 2px;
      padding: 1.2mm 2.2mm;
      margin-bottom: 2.2mm;
    }

    /* 2. Order Info Grid */
    .po-order-info-card {
      border: 1px solid #E2E8F0;
      border-radius: 4px;
      padding: 3mm;
      background: #FFFFFF;
    }

    .po-info-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 2.5mm 3.5mm;
    }

    .po-info-item {
      display: flex;
      flex-direction: column;
      gap: 0.5mm;
    }

    .po-info-span-2 {
      grid-column: span 2;
    }

    .po-info-label {
      font-size: 6.3pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748B;
      letter-spacing: 0.2px;
    }

    .po-info-value {
      font-size: 8pt;
      color: #1E293B;
    }

    /* 3. Progress */
    .po-progress-card {
      border: 1px solid #E2E8F0;
      border-radius: 4px;
      padding: 2.5mm 3mm;
      background: #F8FAFC;
    }

    .po-progress-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5mm;
    }

    .po-progress-subtitle {
      font-size: 7pt;
      color: #64748B;
      margin-top: 0.8mm;
    }

    .po-progress-pct {
      font-size: 11pt;
      font-weight: 800;
      color: #2563EB;
    }

    .po-progress-track {
      width: 100%;
      height: 3mm;
      background: #E2E8F0;
      border-radius: 999px;
      overflow: hidden;
    }

    .po-progress-fill {
      height: 100%;
      background: #2563EB;
      border-radius: 999px;
    }

    /* Tables */
    .po-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.4pt;
    }

    .po-table thead {
      display: table-header-group;
    }

    .po-table th {
      background: #EFF6FF;
      color: #1E293B;
      font-size: 6.8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      text-align: left;
      padding: 1.8mm 2mm;
      border: 1px solid #CBD5E1;
      border-bottom: 1.5px solid #93C5FD;
    }

    .po-table th.po-text-right { text-align: right; }
    .po-table th.po-text-center { text-align: center; }

    .po-table td {
      padding: 1.8mm 2mm;
      border: 1px solid #E2E8F0;
      vertical-align: top;
      color: #1E293B;
    }

    .po-table tbody tr:nth-child(even) {
      background: #F8FAFC;
    }

    .po-step-badge {
      display: inline-block;
      padding: 0.5mm 1.8mm;
      border-radius: 3px;
      font-size: 6.5pt;
      font-weight: 700;
      border: 1px solid #CBD5E1;
      white-space: nowrap;
    }

    .po-step-planned { background: #F1F5F9; color: #475569; border-color: #CBD5E1; }
    .po-step-inprogress { background: #EFF6FF; color: #1D4ED8; border-color: #BFDBFE; }
    .po-step-completed { background: #ECFDF5; color: #059669; border-color: #A7F3D0; }
    .po-step-cancelled { background: #FEF2F2; color: #DC2626; border-color: #FECACA; }

    .po-empty-box {
      border: 1px dashed #CBD5E1;
      border-radius: 4px;
      padding: 3mm;
      text-align: center;
      font-size: 7.4pt;
      font-style: italic;
      color: #64748B;
      background: #F8FAFC;
    }

    /* Financial Summary */
    .po-cost-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 2.5mm;
    }

    .po-cost-card {
      border: 1px solid #E2E8F0;
      border-radius: 4px;
      padding: 2.5mm;
      background: #F8FAFC;
    }

    .po-cost-highlight {
      background: #EFF6FF;
      border: 1.5px solid #2563EB;
      color: #1E293B;
    }

    .po-cost-label {
      font-size: 6.4pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748B;
    }

    .po-cost-highlight .po-cost-label {
      color: #1E3A8A;
    }

    .po-cost-value {
      font-size: 9.5pt;
      font-weight: 800;
      color: #1E293B;
      margin-top: 0.8mm;
    }

    .po-cost-highlight .po-cost-value {
      color: #1D4ED8;
    }

    .po-cost-sub {
      font-size: 6.2pt;
      color: #64748B;
      margin-top: 0.6mm;
    }

    .po-cost-highlight .po-cost-sub {
      color: #334155;
      font-weight: 600;
    }

    /* Notes */
    .po-notes-box {
      border: 1px solid #E2E8F0;
      border-left: 2.5px solid #2563EB;
      border-radius: 4px;
      padding: 2.5mm 3mm;
      background: #F8FAFC;
    }

    .po-notes-content {
      font-size: 7.5pt;
      color: #334155;
      white-space: pre-wrap;
      line-height: 1.4;
    }

    /* Signatures */
    .po-signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4mm;
      margin-top: 5mm;
    }

    .po-sig-box {
      border: 1px solid #CBD5E1;
      border-radius: 4px;
      padding: 2.5mm;
      background: #F8FAFC;
      text-align: center;
      min-height: 22mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .po-sig-title {
      font-size: 6.8pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #1E293B;
    }

    .po-sig-space {
      flex: 1;
      min-height: 10mm;
    }

    .po-sig-caption {
      font-size: 6pt;
      color: #64748B;
      border-top: 1px dashed #CBD5E1;
      padding-top: 1mm;
    }

    /* Footer */
    .po-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #CBD5E1;
      padding-top: 2mm;
      margin-top: 4mm;
      font-size: 6.5pt;
      color: #64748B;
    }

    .po-avoid-break {
      page-break-inside: avoid;
      break-inside: avoid;
    }

    @media print {
      body {
        margin: 0;
        padding: 0;
        background: #fff !important;
      }
      .print-container.production-order-print-page {
        max-width: none !important;
        width: 100% !important;
        padding: 0 !important;
      }
      thead {
        display: table-header-group !important;
      }
      tr,
      .po-avoid-break {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
    }
  `;
}

export function getProductionMonthlyPayrollPrintStyles(periodLabel?: string): string {
  const safePeriod = (periodLabel || '').replace(/["\\]/g, '').slice(0, 60);
  const leftFooterContent = safePeriod
    ? `"RÉCAPITULATIF MENSUEL DES RÉMUNÉRATIONS — ${safePeriod}"`
    : '"RÉCAPITULATIF MENSUEL DES RÉMUNÉRATIONS"';

  return `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@600;700;800&display=swap');

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    @page {
      size: A4 portrait;
      margin: 10mm 10mm 14mm 10mm;
      @bottom-left {
        content: ${leftFooterContent};
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 6.5pt;
        color: #64748B;
      }
      @bottom-right {
        content: "Page " counter(page) " / " counter(pages);
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 6.5pt;
        font-weight: 600;
        color: #334155;
      }
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #FFFFFF !important;
      color: #1E293B;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-size: 8pt;
      line-height: 1.35;
    }

    .print-container.production-monthly-payroll-print-page {
      width: 100%;
      max-width: 190mm;
      margin: 0 auto;
      background: #FFFFFF !important;
      color: #1E293B;
    }

    .pmp-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
    }

    .pmp-bold { font-weight: 700; }
    .pmp-semibold { font-weight: 600; }
    .pmp-uppercase { text-transform: uppercase; letter-spacing: 0.3px; }
    .pmp-text-right { text-align: right; }
    .pmp-text-blue { color: #2563EB; }
    .pmp-text-emerald { color: #059669; }

    /* 1. Header */
    .pmp-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 6mm;
      padding-bottom: 4mm;
      margin-bottom: 4.5mm;
      background: #FFFFFF;
      border-bottom: 1.5px solid #2563EB;
    }

    .pmp-company-block {
      flex: 1;
      min-width: 0;
    }

    .pmp-brand-row {
      display: flex;
      align-items: center;
      gap: 3mm;
      margin-bottom: 1.5mm;
    }

    .pmp-company-logo {
      max-height: 13mm;
      max-width: 32mm;
      object-fit: contain;
    }

    .pmp-logo-emblem {
      width: 11mm;
      height: 11mm;
      border-radius: 2.5mm;
      background: #EFF6FF;
      color: #1E3A8A;
      border: 1.5px solid #BFDBFE;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Outfit', sans-serif;
      font-weight: 800;
      font-size: 10pt;
      letter-spacing: 0.5px;
      flex-shrink: 0;
    }

    .pmp-company-name {
      font-family: 'Outfit', sans-serif;
      font-size: 12.5pt;
      font-weight: 800;
      color: #1E293B;
      line-height: 1.15;
    }

    .pmp-company-meta {
      font-size: 7pt;
      color: #475569;
      line-height: 1.3;
    }

    .pmp-doc-identity {
      text-align: right;
      border: 1px solid #CBD5E1;
      border-top: 2.5px solid #2563EB;
      border-radius: 4px;
      padding: 2.5mm 3.5mm;
      background: #F8FAFC;
      min-width: 72mm;
    }

    .pmp-doc-kicker {
      font-size: 6.3pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #64748B;
    }

    .pmp-doc-title {
      font-family: 'Outfit', sans-serif;
      font-size: 10.5pt;
      font-weight: 800;
      color: #1E293B;
      letter-spacing: 0.2px;
      margin-top: 0.6mm;
    }

    .pmp-period-wrap {
      margin-top: 1.5mm;
    }

    .pmp-period-badge {
      display: inline-block;
      padding: 0.7mm 2.5mm;
      border-radius: 999px;
      font-size: 7.2pt;
      font-weight: 700;
      background: #EFF6FF;
      color: #1D4ED8;
      border: 1px solid #BFDBFE;
    }

    .pmp-doc-date {
      font-size: 6.5pt;
      color: #64748B;
      margin-top: 1.5mm;
    }

    /* Sections */
    .pmp-section {
      margin-bottom: 4.5mm;
    }

    .pmp-section-title {
      font-size: 7.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #1E293B;
      background: #EFF6FF;
      border-left: 2.5px solid #2563EB;
      border-bottom: 1px solid #BFDBFE;
      border-radius: 2px;
      padding: 1.2mm 2.2mm;
      margin-bottom: 2.5mm;
    }

    /* 2. KPI Summary Cards */
    .pmp-kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 2.5mm;
    }

    .pmp-kpi-card {
      border: 1px solid #E2E8F0;
      border-radius: 4px;
      padding: 2.5mm 3mm;
      background: #F8FAFC;
    }

    .pmp-kpi-emerald {
      background: #ECFDF5;
      border-color: #A7F3D0;
    }

    .pmp-kpi-highlight {
      background: #EFF6FF;
      border: 1.5px solid #2563EB;
    }

    .pmp-kpi-label {
      font-size: 6.2pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.2px;
      color: #64748B;
    }

    .pmp-kpi-highlight .pmp-kpi-label {
      color: #1E3A8A;
    }

    .pmp-kpi-value {
      font-size: 10pt;
      font-weight: 800;
      color: #1E293B;
      margin-top: 1mm;
    }

    .pmp-kpi-highlight .pmp-kpi-value {
      color: #1D4ED8;
      font-size: 10.5pt;
    }

    .pmp-kpi-unit {
      font-size: 6.8pt;
      font-weight: 700;
      color: #64748B;
    }

    .pmp-kpi-highlight .pmp-kpi-unit {
      color: #2563EB;
    }

    .pmp-kpi-sub {
      font-size: 6.4pt;
      color: #64748B;
      margin-top: 0.8mm;
    }

    /* 3. Worker Breakdown Table */
    .pmp-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 7.4pt;
    }

    .pmp-table thead {
      display: table-header-group;
    }

    .pmp-table th {
      background: #EFF6FF;
      color: #1E293B;
      font-size: 6.6pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.25px;
      text-align: left;
      padding: 2mm 2mm;
      border: 1px solid #CBD5E1;
      border-bottom: 1.5px solid #93C5FD;
    }

    .pmp-table th.pmp-text-right {
      text-align: right;
    }

    .pmp-table td {
      padding: 2mm 2mm;
      border: 1px solid #E2E8F0;
      vertical-align: middle;
      color: #1E293B;
    }

    .pmp-table tbody tr:nth-child(even) {
      background: #F8FAFC;
    }

    .pmp-payable-cell {
      background: #F8FAFC;
      color: #0F172A;
      font-size: 7.8pt;
    }

    .pmp-total-row td {
      background: #EFF6FF !important;
      border-top: 1.5px solid #2563EB;
      border-bottom: 1.5px solid #2563EB;
      padding: 2.3mm 2mm;
      color: #1E293B;
    }

    .pmp-total-payable {
      font-size: 8.6pt;
      font-weight: 800;
      color: #1D4ED8 !important;
    }

    .pmp-empty-box {
      border: 1px dashed #CBD5E1;
      border-radius: 4px;
      padding: 4mm;
      text-align: center;
      font-size: 7.6pt;
      font-style: italic;
      color: #64748B;
      background: #F8FAFC;
    }

    /* 4. Note Box */
    .pmp-note-box {
      border: 1px solid #E2E8F0;
      border-left: 2.5px solid #2563EB;
      border-radius: 4px;
      padding: 2.2mm 3mm;
      background: #F8FAFC;
    }

    .pmp-note-text {
      font-size: 7pt;
      color: #475569;
      line-height: 1.4;
    }

    /* 5. Signatures */
    .pmp-signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4mm;
      margin-top: 6mm;
    }

    .pmp-sig-box {
      border: 1px solid #CBD5E1;
      border-radius: 4px;
      padding: 2.5mm;
      background: #F8FAFC;
      text-align: center;
      min-height: 24mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .pmp-sig-title {
      font-size: 6.8pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #1E293B;
    }

    .pmp-sig-space {
      flex: 1;
      min-height: 12mm;
    }

    .pmp-sig-caption {
      font-size: 6pt;
      color: #64748B;
      border-top: 1px dashed #CBD5E1;
      padding-top: 1mm;
    }

    /* 6. Footer */
    .pmp-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #CBD5E1;
      padding-top: 2mm;
      margin-top: 5mm;
      font-size: 6.5pt;
      color: #64748B;
    }

    .pmp-avoid-break {
      page-break-inside: avoid;
      break-inside: avoid;
    }

    @media print {
      body {
        margin: 0;
        padding: 0;
        background: #FFFFFF !important;
      }
      .print-container.production-monthly-payroll-print-page {
        max-width: none !important;
        width: 100% !important;
        padding: 0 !important;
      }
      thead {
        display: table-header-group !important;
      }
      tr,
      .pmp-avoid-break {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
    }
  `;
}
