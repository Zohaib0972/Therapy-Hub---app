import html2canvas from 'html2canvas';
import * as XLSX from 'xlsx';
import { DualReceiptRecord } from '../types';

export type ReceiptPrintMode = 'both' | 'client' | 'office';

function escapeHtml(str?: string | null): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function sanitizeFilenamePart(raw?: string | null): string {
  const cleaned = (raw || 'Receipt').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
  return cleaned || 'Receipt';
}

/**
 * Self-contained pure-hex CSS for A4 Dual / Single Receipts (safe for @media print,
 * pop-out preview windows, standalone .html downloads, and html2canvas JPG rendering).
 */
export function getReceiptPrintCss(): string {
  return `
    @page {
      size: A4 portrait;
      margin: 4mm 6mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    .receipt-print-root,
    .receipt-print-area {
      background: #ffffff;
      color: #000000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.25;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .receipt-print-area.page-container {
      width: 100%;
      max-width: 198mm;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 282mm;
      box-sizing: border-box;
      background: #ffffff;
      color: #000000;
    }
    .receipt-print-area.page-container.single-mode-container {
      justify-content: center;
      min-height: 282mm;
    }
    .receipt-print-area .receipt-card {
      position: relative;
      width: 100%;
      min-height: 134mm;
      border: 1.5px solid #000000;
      border-radius: 12px;
      padding: 8px 12px 7px 12px;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-sizing: border-box;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .receipt-print-area .receipt-card.single-mode-card {
      min-height: 272mm;
      padding: 16px 22px;
      border-radius: 16px;
      border: 2px solid #000000;
    }
    .receipt-print-area .receipt-card.single-mode-card .clinic-title {
      font-size: 26px;
      margin-top: 4px;
    }
    .receipt-print-area .receipt-card.single-mode-card .branch-subtitle {
      font-size: 11px;
      margin-top: 3px;
    }
    .receipt-print-area .receipt-card.single-mode-card .info-box {
      padding: 10px 14px;
      font-size: 11.5px;
      margin-top: 8px;
    }
    .receipt-print-area .receipt-card.single-mode-card .field-row .label {
      font-size: 11px;
    }
    .receipt-print-area .receipt-card.single-mode-card .field-row .val {
      font-size: 12px;
    }
    .receipt-print-area .receipt-card.single-mode-card .field-row .receipt-no {
      font-size: 14px;
    }
    .receipt-print-area .receipt-card.single-mode-card .timetable th {
      font-size: 10.5px;
      padding: 5px 8px;
    }
    .receipt-print-area .receipt-card.single-mode-card .timetable td {
      font-size: 11px;
      padding: 6px 8px;
    }
    .receipt-print-area .receipt-card.single-mode-card .timetable-title {
      font-size: 11px;
      margin-bottom: 4px;
    }
    .receipt-print-area .receipt-card.single-mode-card .stamp-box {
      padding: 8px 24px;
    }
    .receipt-print-area .receipt-card.single-mode-card .stamp-box span {
      font-size: 11px;
    }
    .receipt-print-area .receipt-card.single-mode-card .signature-box {
      font-size: 12px;
    }

    /* Header (Non-overlapping 3-column grid so copy badge never overlaps logo) */
    .receipt-print-area .header-container {
      width: 100%;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .receipt-print-area .header-top-grid {
      width: 100%;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: start;
      gap: 6px;
    }
    .receipt-print-area .header-spacer {
      min-width: 1px;
    }
    .receipt-print-area .copy-badge-wrap {
      display: flex;
      justify-content: flex-end;
      align-items: flex-start;
    }
    .receipt-print-area .copy-badge {
      background: #000000;
      color: #ffffff;
      font-size: 9.5px;
      font-weight: 900;
      letter-spacing: 0.5px;
      padding: 3px 9px;
      border-radius: 3px;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .receipt-print-area .blue-capsule {
      background: #003884;
      color: #ffffff;
      padding: 4px 18px;
      border-radius: 10px;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      margin-top: 1px;
    }
    .receipt-print-area .houses-row {
      display: flex;
      align-items: flex-end;
      gap: 5px;
      justify-content: center;
    }
    .receipt-print-area .house {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .receipt-print-area .roof {
      width: 0;
      height: 0;
      border-left: 6px solid transparent;
      border-right: 6px solid transparent;
      border-bottom: 7px solid #ffffff;
    }
    .receipt-print-area .body {
      width: 12px;
      height: 11px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .receipt-print-area .dot {
      width: 4px;
      height: 4px;
      background: #003884;
      border-radius: 50%;
    }
    .receipt-print-area .motto {
      color: #facc15;
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.3px;
      margin-top: 2px;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .receipt-print-area .clinic-title {
      color: #157347;
      font-size: 20px;
      font-weight: 900;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      font-family: Georgia, "Times New Roman", serif;
      margin-top: 3px;
      line-height: 1.1;
    }
    .receipt-print-area .branch-subtitle {
      font-size: 9px;
      font-weight: 800;
      color: #000000;
      margin-top: 2px;
    }

    /* Box Grids */
    .receipt-print-area .info-box {
      border: 1.5px solid #000000;
      border-radius: 9px;
      padding: 5px 8px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      column-gap: 14px;
      row-gap: 3px;
      font-size: 9.5px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .receipt-print-area .meta-box {
      margin-top: 4px;
    }
    .receipt-print-area .bank-box {
      margin-top: 4px;
    }
    .receipt-print-area .col {
      display: flex;
      flex-direction: column;
      gap: 2.5px;
      min-width: 0;
    }
    .receipt-print-area .field-row {
      display: flex;
      align-items: baseline;
      gap: 4px;
      min-width: 0;
    }
    .receipt-print-area .field-row .label {
      font-weight: 900;
      color: #000000;
      white-space: nowrap;
      font-size: 9px;
      flex-shrink: 0;
    }
    .receipt-print-area .field-row .val {
      font-weight: 700;
      color: #000000;
      font-size: 9.5px;
      word-break: break-word;
      overflow-wrap: anywhere;
    }
    .receipt-print-area .field-row .receipt-no {
      color: #0070c0;
      font-weight: 900;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .receipt-print-area .field-row .amount-val {
      font-weight: 900;
      font-size: 10px;
    }

    /* Session Timetable */
    .receipt-print-area .timetable-section {
      margin-top: 4px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .receipt-print-area .timetable-title {
      font-size: 9px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 2px;
      color: #000000;
    }
    .receipt-print-area .timetable {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #000000;
      font-size: 9px;
    }
    .receipt-print-area .timetable th {
      background: #000000;
      color: #ffffff;
      font-weight: 900;
      font-size: 8.5px;
      text-align: left;
      padding: 3px 6px;
      border: 1px solid #000000;
      letter-spacing: 0.3px;
      text-transform: uppercase;
    }
    .receipt-print-area .timetable td {
      padding: 3px 6px;
      border: 1px solid #000000;
      font-weight: 700;
      color: #000000;
      word-break: break-word;
    }

    /* Footer Stamp & Signature */
    .receipt-print-area .footer-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 4px;
      gap: 12px;
    }
    .receipt-print-area .stamp-box {
      border: 1.5px dashed #000000;
      border-radius: 8px;
      padding: 4px 14px;
      display: inline-block;
      color: #1e293b;
    }
    .receipt-print-area .stamp-box span {
      font-size: 8.5px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .receipt-print-area .signature-box {
      font-size: 9.5px;
      font-weight: 700;
      color: #000000;
      text-align: right;
    }

    /* Divider */
    .receipt-print-area .cut-divider {
      height: 9mm;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .receipt-print-area .cut-line {
      width: 100%;
      border-top: 1.5px dashed #4b5563;
    }
    .receipt-print-area .cut-badge {
      position: absolute;
      background: #ffffff;
      padding: 0 10px;
      font-size: 9px;
      font-weight: 900;
      letter-spacing: 1px;
      color: #1f2937;
      text-transform: uppercase;
    }

    /* Pop-out toolbar (hidden on print) */
    .popout-print-toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: #0f172a;
      color: #ffffff;
      padding: 10px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
      margin-bottom: 10px;
    }
    .popout-print-toolbar button {
      border: none;
      border-radius: 8px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .popout-btn-print {
      background: #0284c7;
      color: #ffffff;
    }
    .popout-btn-close {
      background: #334155;
      color: #e2e8f0;
    }
    @media print {
      .no-print,
      .popout-print-toolbar {
        display: none !important;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        overflow: visible !important;
      }
    }
  `;
}

/**
 * Generates the inner `.receipt-print-area` HTML body (Office + Cut + Client Copy)
 * safe to inject directly into a DOM mount without nested <html>/<head> tags.
 */
export function generateDualReceiptBodyHtml(
  data: DualReceiptRecord,
  mode: ReceiptPrintMode = 'both'
): string {
  const isSingleMode = mode === 'client' || mode === 'office';
  const rows = Array.isArray(data.sessionTimetable) ? data.sessionTimetable : [];
  const grnDisplay = data.grn || data.receiptNo || 'GR-1001';
  const receivedFromFull = `${data.prefix ? data.prefix + ' ' : ''}${data.receivedFrom || ''}`.trim() || '—';
  const studentDisplay =
    data.studentName &&
    data.studentName.trim() &&
    data.studentName.trim().toLowerCase() !== (data.receivedFrom || '').trim().toLowerCase()
      ? ` (${escapeHtml(data.studentName.trim())})`
      : '';

  const renderSingleReceiptCard = (copyType: 'OFFICE COPY' | 'CLIENT COPY') => `
    <div class="receipt-card ${isSingleMode ? 'single-mode-card' : ''}">
      <div class="header-container">
        <div class="header-top-grid">
          <div class="header-spacer"></div>
          <div class="blue-capsule">
            <div class="houses-row">
              <div class="house">
                <div class="roof" style="border-bottom-color: #00bcda;"></div>
                <div class="body" style="background-color: #00bcda;"><div class="dot"></div></div>
              </div>
              <div class="house">
                <div class="roof" style="border-bottom-color: #22c55e;"></div>
                <div class="body" style="background-color: #22c55e;"><div class="dot"></div></div>
              </div>
              <div class="house">
                <div class="roof" style="border-bottom-color: #eab308;"></div>
                <div class="body" style="background-color: #eab308;"><div class="dot"></div></div>
              </div>
              <div class="house">
                <div class="roof" style="border-bottom-color: #f97316;"></div>
                <div class="body" style="background-color: #f97316;"><div class="dot"></div></div>
              </div>
              <div class="house">
                <div class="roof" style="border-bottom-color: #ef4444;"></div>
                <div class="body" style="background-color: #ef4444;"><div class="dot"></div></div>
              </div>
            </div>
            <div class="motto">All Therapies Under One Roof</div>
          </div>
          <div class="copy-badge-wrap">
            <div class="copy-badge">${copyType}</div>
          </div>
        </div>

        <div class="clinic-title">${escapeHtml(data.branchName || 'THERAPY HUB')}</div>
        <div class="branch-subtitle">${escapeHtml(data.branchSubtitle || '')}</div>
      </div>

      <div class="info-box meta-box">
        <div class="col left-col">
          <div class="field-row">
            <span class="label">GENERAL REG. NO (GRN):</span>
            <span class="val receipt-no">${escapeHtml(grnDisplay)}</span>
          </div>
          <div class="field-row">
            <span class="label">RECEIVED FROM:</span>
            <span class="val">${escapeHtml(receivedFromFull)}${studentDisplay}</span>
          </div>
          <div class="field-row">
            <span class="label">PAYMENT MODE:</span>
            <span class="val">${escapeHtml(data.paymentMode || 'Cash')}</span>
          </div>
        </div>
        <div class="col right-col">
          <div class="field-row">
            <span class="label">DATE:</span>
            <span class="val">${escapeHtml(data.date || '')}</span>
          </div>
          <div class="field-row">
            <span class="label">AMOUNT PAID:</span>
            <span class="val amount-val">${escapeHtml(data.amountPaid || 'Rs. 0/-')}</span>
          </div>
          <div class="field-row">
            <span class="label">DESCRIPTION:</span>
            <span class="val">${escapeHtml(data.description || '')}</span>
          </div>
        </div>
      </div>

      <div class="timetable-section">
        <div class="timetable-title">SESSION TIMETABLE</div>
        <table class="timetable">
          <thead>
            <tr>
              <th style="width: 32%;">SESSION TYPE</th>
              <th style="width: 26%;">THERAPIST NAME</th>
              <th style="width: 20%;">SCHEDULED DAYS</th>
              <th style="width: 22%;">TIMINGS</th>
            </tr>
          </thead>
          <tbody>
            ${
              rows.length > 0
                ? rows
                    .map(
                      (row) => `
              <tr>
                <td>${escapeHtml(row?.sessionType || '')}</td>
                <td>${escapeHtml(row?.therapistName || '')}</td>
                <td style="text-transform: uppercase;">${escapeHtml(row?.scheduledDays || '')}</td>
                <td style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">${escapeHtml(row?.timings || '')}</td>
              </tr>`
                    )
                    .join('')
                : `
              <tr>
                <td colspan="4" style="text-align: center; color: #475569;">No scheduled session rows specified</td>
              </tr>`
            }
          </tbody>
        </table>
      </div>

      <div class="info-box bank-box">
        <div class="col left-col">
          <div class="field-row">
            <span class="label">BANK NAME:</span>
            <span class="val">${escapeHtml(data.bankName || '')}</span>
          </div>
          <div class="field-row">
            <span class="label">ACCOUNT NO:</span>
            <span class="val" style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">${escapeHtml(data.accountNo || '')}</span>
          </div>
          <div class="field-row">
            <span class="label">CONTACT NO:</span>
            <span class="val">${escapeHtml(data.contactNo || '')}</span>
          </div>
        </div>
        <div class="col right-col">
          <div class="field-row">
            <span class="label">ACC TITLE:</span>
            <span class="val">${escapeHtml(data.accTitle || '')}</span>
          </div>
          <div class="field-row">
            <span class="label">IBAN:</span>
            <span class="val" style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">${escapeHtml(data.iban || '')}</span>
          </div>
        </div>
      </div>

      <div class="footer-row">
        <div class="stamp-box">
          <span>${escapeHtml(data.stampText || 'OFFICIAL STAMP')}</span>
        </div>
        <div class="signature-box">
          <span>${escapeHtml(data.signatureTitle || 'Authorized Signature: __________________')}</span>
        </div>
      </div>
    </div>
  `;

  return `
    <div class="receipt-print-area page-container ${isSingleMode ? 'single-mode-container' : ''}">
      ${
        mode === 'office'
          ? renderSingleReceiptCard('OFFICE COPY')
          : mode === 'client'
          ? renderSingleReceiptCard('CLIENT COPY')
          : `
            ${renderSingleReceiptCard('OFFICE COPY')}
            <div class="cut-divider">
              <div class="cut-line"></div>
              <div class="cut-badge">&#9986; CUT HERE</div>
            </div>
            ${renderSingleReceiptCard('CLIENT COPY')}
          `
      }
    </div>
  `;
}

/**
 * Generates exact standalone self-contained HTML for the 2-in-1 Dual Receipt
 * fitting precisely on 1 single A4 portrait sheet (210mm x 297mm).
 */
export function generateDualReceiptHtml(
  data: DualReceiptRecord,
  mode: ReceiptPrintMode = 'both',
  options?: { includePrintToolbar?: boolean }
): string {
  const grnLabel = escapeHtml(data.grn || data.receiptNo || 'GR-1001');
  const bodyHtml = generateDualReceiptBodyHtml(data, mode);
  const toolbarHtml = options?.includePrintToolbar
    ? `
    <div class="popout-print-toolbar no-print">
      <div style="font-size:12px;font-weight:700;">
        Therapy Hub • Official A4 Receipt Preview (${grnLabel})
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <button type="button" class="popout-btn-print" onclick="window.focus();window.print();">Print / Save PDF (A4)</button>
        <button type="button" class="popout-btn-close" onclick="window.close();">Close</button>
      </div>
    </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Therapy Hub - Official Fee Receipt (${grnLabel})</title>
  <style>${getReceiptPrintCss()}</style>
</head>
<body class="receipt-print-root">
  ${toolbarHtml}
  ${bodyHtml}
</body>
</html>`;
}

/**
 * Reliable execution of print for Dual or Single Receipt:
 * 1. Injects ONLY the receipt sheet + scoped A4 print CSS into `#therapy-hub-receipt-print-mount`.
 * 2. Attempts native `window.print()` and tracks `beforeprint`.
 * 3. If `window.print()` is blocked by a sandboxed iframe or throws, opens a clean
 *    self-contained pop-out print preview tab/window with A4 `@media print` CSS and calls `print()`.
 * 4. If pop-ups are blocked, invokes `onPopupBlocked` / clear status error so UI shows guidance.
 */
export function executeDualReceiptPrint(
  data: DualReceiptRecord,
  options?: {
    mode?: ReceiptPrintMode;
    onSuccess?: (method?: 'native' | 'popout') => void;
    onPopupBlocked?: () => void;
    onError?: (err: Error) => void;
  }
): void {
  try {
    const mode = options?.mode || 'both';
    const bodyHtml = generateDualReceiptBodyHtml(data, mode);
    const fullPopoutHtml = generateDualReceiptHtml(data, mode, { includePrintToolbar: true });

    const MOUNT_ID = 'therapy-hub-receipt-print-mount';
    let mount = document.getElementById(MOUNT_ID);
    if (!mount) {
      mount = document.createElement('div');
      mount.id = MOUNT_ID;
      document.body.appendChild(mount);
    }

    mount.innerHTML = `<style>${getReceiptPrintCss()}</style>${bodyHtml}`;
    document.body.classList.add('printing-dual-receipt');
    document.documentElement.classList.add('printing-dual-receipt');

    let cleanedUp = false;
    let beforePrintFired = false;
    let fallbackTriggered = false;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;
    let sandboxCheckTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (safetyTimer) clearTimeout(safetyTimer);
      if (sandboxCheckTimer) clearTimeout(sandboxCheckTimer);
      document.body.classList.remove('printing-dual-receipt');
      document.documentElement.classList.remove('printing-dual-receipt');
      if (mount && document.body.contains(mount)) {
        mount.innerHTML = '';
      }
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };

    const onBeforePrint = () => {
      beforePrintFired = true;
      if (sandboxCheckTimer) {
        clearTimeout(sandboxCheckTimer);
        sandboxCheckTimer = null;
      }
    };

    const onAfterPrint = () => {
      cleanup();
    };

    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    // Generous safety timeout so users configuring print settings are never interrupted mid-dialog
    safetyTimer = setTimeout(cleanup, 60000);

    const openPopoutPrintPreview = () => {
      if (fallbackTriggered) return;
      fallbackTriggered = true;
      cleanup();

      let printWin: Window | null = null;
      try {
        printWin = window.open('', '_blank', 'width=940,height=1040,scrollbars=yes,resizable=yes');
      } catch {
        printWin = null;
      }

      if (!printWin || printWin.closed || typeof printWin.closed === 'undefined') {
        if (options?.onPopupBlocked) {
          options.onPopupBlocked();
        } else if (options?.onError) {
          options.onError(new Error('Pop-up print window was blocked by the browser.'));
        }
        return;
      }

      try {
        printWin.document.open();
        printWin.document.write(fullPopoutHtml);
        printWin.document.close();

        setTimeout(() => {
          try {
            printWin?.focus();
            printWin?.print();
          } catch (printErr) {
            console.warn('Pop-out window print call deferred to manual toolbar button:', printErr);
          }
        }, 250);

        if (options?.onSuccess) {
          options.onSuccess('popout');
        }
      } catch (writeErr) {
        if (options?.onError) {
          options.onError(writeErr as Error);
        }
      }
    };

    const isInIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    setTimeout(() => {
      try {
        window.focus();
        window.print();

        if (beforePrintFired) {
          options?.onSuccess?.('native');
          return;
        }

        // If native print was silently ignored inside a sandboxed iframe, open the pop-out preview window
        sandboxCheckTimer = setTimeout(() => {
          if (!beforePrintFired && !fallbackTriggered) {
            if (isInIframe) {
              openPopoutPrintPreview();
            } else {
              // Desktop browsers where beforeprint event may be skipped (rare)
              options?.onSuccess?.('native');
            }
          }
        }, 380);
      } catch (err) {
        console.warn('Native window.print threw, launching pop-out preview:', err);
        openPopoutPrintPreview();
      }
    }, 60);
  } catch (err) {
    console.error('All print methods failed:', err);
    if (options?.onError) {
      options.onError(err as Error);
    }
  }
}

/**
 * Downloads the receipt as a standalone, printable HTML slip file
 */
export function downloadReceiptHtmlFile(
  data: DualReceiptRecord,
  mode: ReceiptPrintMode = 'both',
  filename?: string
): void {
  const html = generateDualReceiptHtml(data, mode, { includePrintToolbar: true });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeGrn = sanitizeFilenamePart(data.grn || data.receiptNo);
  a.href = url;
  a.download =
    filename ||
    `TherapyHub_Receipt_${safeGrn}_${mode}_${new Date().toISOString().split('T')[0]}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Normalizes modern CSS Color 4 strings (oklch / oklab / color-mix) into standard hex/rgb
 * using a 2D canvas context so html2canvas never throws on Tailwind v4 colors.
 */
function normalizeCssColorValue(value: string): string {
  if (!value || (!value.includes('oklch') && !value.includes('oklab') && !value.includes('color-mix'))) {
    return value;
  }
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const ctx = c.getContext('2d');
    if (!ctx) return '#000000';
    ctx.fillStyle = '#000000';
    ctx.fillStyle = value;
    return ctx.fillStyle || '#000000';
  } catch {
    return '#000000';
  }
}

function sanitizeClonedNodeColors(clonedElement: HTMLElement): void {
  const view = clonedElement.ownerDocument?.defaultView || window;
  const allNodes = [clonedElement, ...Array.from(clonedElement.querySelectorAll<HTMLElement>('*'))];
  const colorProps: Array<keyof CSSStyleDeclaration> = [
    'color',
    'backgroundColor',
    'borderTopColor',
    'borderRightColor',
    'borderBottomColor',
    'borderLeftColor',
    'outlineColor',
  ];

  allNodes.forEach((node) => {
    try {
      const computed = view.getComputedStyle(node);
      colorProps.forEach((prop) => {
        const val = computed[prop] as string;
        if (val && (val.includes('oklch') || val.includes('oklab') || val.includes('color-mix'))) {
          (node.style as any)[prop] = normalizeCssColorValue(val);
        }
      });
    } catch {
      // Ignore unstyleable SVG/pseudo elements
    }
  });
}

/**
 * Exports a DualReceiptRecord as a crisp, A4-proportioned JPG image using an isolated
 * pure-hex offscreen sheet (immune to mobile viewport squishing & Tailwind v4 oklch crashes).
 */
export async function downloadReceiptRecordAsJpg(
  data: DualReceiptRecord,
  mode: ReceiptPrintMode,
  filename: string
): Promise<void> {
  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-99999px';
  wrapper.style.top = '0';
  wrapper.style.width = '794px';
  wrapper.style.padding = '16px';
  wrapper.style.background = '#ffffff';
  wrapper.style.color = '#000000';
  wrapper.style.zIndex = '-1';
  wrapper.innerHTML = `<style>${getReceiptPrintCss()}</style>${generateDualReceiptBodyHtml(data, mode)}`;

  document.body.appendChild(wrapper);

  try {
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 40)));
    const target = (wrapper.querySelector('.receipt-print-area') as HTMLElement) || wrapper;
    const canvas = await html2canvas(target, {
      scale: 2.2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      width: target.scrollWidth || 762,
      windowWidth: 794,
    });

    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename.endsWith('.jpg') || filename.endsWith('.jpeg') ? filename : `${filename}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    if (document.body.contains(wrapper)) {
      document.body.removeChild(wrapper);
    }
  }
}

/**
 * Exports a live DOM element as a high quality JPG image file using html2canvas
 * with automatic Tailwind v4 oklch/oklab color sanitization.
 */
export async function downloadReceiptAsJpg(
  element: HTMLElement,
  filename: string
): Promise<void> {
  if (!element || element.scrollWidth === 0 || element.scrollHeight === 0) {
    throw new Error('Receipt preview element has zero dimensions.');
  }

  const canvas = await html2canvas(element, {
    scale: 2.2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    windowWidth: element.scrollWidth,
    windowHeight: element.scrollHeight,
    onclone: (_clonedDoc, clonedEl) => {
      sanitizeClonedNodeColors(clonedEl);
    },
  });

  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename.endsWith('.jpg') || filename.endsWith('.jpeg') ? filename : `${filename}.jpg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Exports saved receipts to an Excel (.xlsx) spreadsheet
 */
export function exportReceiptsToExcel(
  receipts: DualReceiptRecord[],
  filename: string = 'TherapyHub_Receipts_Database.xlsx'
): void {
  const safeList = Array.isArray(receipts) ? receipts : [];
  if (safeList.length === 0) {
    throw new Error('No receipts available to export.');
  }

  const rows = safeList.map((r, index) => {
    const timetable = Array.isArray(r.sessionTimetable) ? r.sessionTimetable : [];
    return {
      'Sr No': index + 1,
      'General Reg. No (GRN)': r.grn || r.receiptNo || '',
      'Date': r.date || '',
      'Billing Month': r.billingMonth || '',
      'Guardian / Received From': `${r.prefix ? r.prefix + ' ' : ''}${r.receivedFrom || ''}`.trim(),
      'Student / Child Name': r.studentName || r.receivedFrom || '',
      'Parent Phone': r.parentPhone || '',
      'Amount Paid': r.amountPaid || 'Rs. 0/-',
      'Payment Mode': r.paymentMode || '',
      'Description': r.description || '',
      'Branch': `${r.branchName || 'THERAPY HUB'}${r.branchSubtitle ? ` - ${r.branchSubtitle}` : ''}`,
      'Bank Name': r.bankName || '',
      'Account Title': r.accTitle || '',
      'Account No': r.accountNo || '',
      'IBAN': r.iban || '',
      'Contact Numbers': r.contactNo || '',
      'Session Count': timetable.length,
      'Session Details': timetable
        .map((s) => `${s?.sessionType || ''} [${s?.therapistName || ''} | ${s?.scheduledDays || ''} | ${s?.timings || ''}]`)
        .join('; '),
      'Created At': r.createdAt || '',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Receipts Registry');
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}
