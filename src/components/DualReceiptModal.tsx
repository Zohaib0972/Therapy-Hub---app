import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  Edit3,
  Plus,
  Trash2,
  Sparkles,
  Save,
  Scissors,
  FileText,
  Download,
  Building2,
  Building,
  CheckCircle,
  MessageCircle,
  Copy,
  KeyRound,
} from 'lucide-react';
import { BranchId, DualReceiptRecord, ErpInvoice, PortalTheme, ScheduleMap, UserAccount } from '../types';
import { downloadReceiptHtmlFile, executeDualReceiptPrint } from '../utils/printReceiptUtils';
import {
  buildClientLiveSchedule,
  buildParentWhatsAppMessage,
  buildWhatsAppUrl,
  copyTextToClipboard,
  generateNextGrn,
  normalizeGrn,
} from '../utils/grnUtils';
import { generateUUID } from '../utils/offlineStorage';

export interface ReceiptTimetableRow {
  id: string;
  sessionType: string;
  therapistName: string;
  scheduledDays: string;
  timings: string;
}

export interface DualReceiptData {
  grn?: string;
  receiptNo: string;
  date: string;
  receivedFrom: string;
  studentName?: string;
  parentPhone?: string;
  amountPaid: string;
  paymentMode: string;
  description: string;
  branchName: string;
  branchSubtitle: string;
  sessionTimetable: ReceiptTimetableRow[];
  bankName: string;
  accTitle: string;
  accountNo: string;
  iban: string;
  contactNo: string;
  stampText: string;
  signatureTitle: string;
}

export const SAMPLE_MUHAMMAD_TARIQ_RECEIPT: DualReceiptData = {
  grn: 'GR-1001',
  receiptNo: 'GR-1001',
  date: '24-SEP-2026',
  receivedFrom: 'Mr. Muhammad Tariq',
  studentName: 'Muhammad Tariq',
  parentPhone: '0333-3510743',
  amountPaid: 'Rs. 60,000/-',
  paymentMode: 'Cash',
  description: 'Therapy Fee (24 Sessions / Month)',
  branchName: 'THERAPY HUB',
  branchSubtitle: 'P.E.C.H.S Branch, Karachi | Professional Therapy & Rehabilitation Services',
  sessionTimetable: [
    {
      id: 'row-1',
      sessionType: 'Speech Therapy (ST)',
      therapistName: 'Ms. Sana',
      scheduledDays: 'MON & FRI',
      timings: '11:00 AM - 11:45 AM',
    },
    {
      id: 'row-2',
      sessionType: 'Occupational Therapy (OT)',
      therapistName: 'Ms. Ayesha',
      scheduledDays: 'MON',
      timings: '11:45 AM - 12:30 PM',
    },
  ],
  bankName: 'UBL P.E.C.H.S Block 2',
  accTitle: 'Syeda Raheela Mehmood',
  accountNo: '344466805',
  iban: 'PK86 UNIL 0109 0003 4446 6805',
  contactNo: '0333-3510743 / 0309-2361477',
  stampText: 'OFFICIAL STAMP',
  signatureTitle: 'Authorized Signature: __________________',
};

export const JOHAR_MAIN_RECEIPT_PRESET: DualReceiptData = {
  grn: 'GR-1005',
  receiptNo: 'GR-1005',
  date: '24-SEP-2026',
  receivedFrom: 'Mr. Muhammad Tariq',
  studentName: 'Muhammad Tariq',
  parentPhone: '0321-8291044',
  amountPaid: 'Rs. 60,000/-',
  paymentMode: 'Cash',
  description: 'Therapy Fee (24 Sessions / Month)',
  branchName: 'THERAPY HUB',
  branchSubtitle: 'Johar Branch (Main Branch & Head Office) | Professional Therapy & Rehabilitation Services',
  sessionTimetable: [
    {
      id: 'row-1',
      sessionType: 'Speech Therapy (ST)',
      therapistName: 'Ms. Shawana',
      scheduledDays: 'MON & WED',
      timings: '10:00 AM - 10:45 AM',
    },
    {
      id: 'row-2',
      sessionType: 'Behavioral Therapy (BT)',
      therapistName: 'Ms. Alizeh',
      scheduledDays: 'TUE & THU',
      timings: '11:00 AM - 11:45 AM',
    },
  ],
  bankName: 'Meezan Bank Ltd, Johar Block 13',
  accTitle: 'Therapy Hub Johar Campus',
  accountNo: '02890104882190',
  iban: 'PK45 MEZN 0002 8901 0488 2190',
  contactNo: '0333-3510743 / 0321-8291044',
  stampText: 'OFFICIAL STAMP',
  signatureTitle: 'Authorized Signature: __________________',
};

interface DualReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoiceToPreload?: ErpInvoice | null;
  onSaveInvoice?: (inv: ErpInvoice) => void;
  onIssueReceipt?: (receipt: DualReceiptRecord) => { receipt: DualReceiptRecord; parentUser: UserAccount; isNewAccount: boolean } | void;
  users?: Record<string, UserAccount>;
  schedules?: ScheduleMap;
  receipts?: DualReceiptRecord[];
  activeBranch?: BranchId;
  onShowToast?: (msg: string, type?: 'success' | 'info' | 'error') => void;
  theme?: PortalTheme;
}

// 5 Colorful Houses Logo Component exactly matching user's image
const TherapyHubHousesLogo: React.FC = () => (
  <div className="flex items-end gap-1.5 justify-center">
    {/* House 1: Cyan / Sky Blue */}
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#00bcda]" />
      <div className="w-3 h-2.5 bg-[#00bcda] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
    {/* House 2: Lime Green */}
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#22c55e]" />
      <div className="w-3 h-2.5 bg-[#22c55e] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
    {/* House 3: Yellow */}
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#eab308]" />
      <div className="w-3 h-2.5 bg-[#eab308] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
    {/* House 4: Orange */}
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#f97316]" />
      <div className="w-3 h-2.5 bg-[#f97316] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
    {/* House 5: Red */}
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#ef4444]" />
      <div className="w-3 h-2.5 bg-[#ef4444] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
  </div>
);

export const DualReceiptModal: React.FC<DualReceiptModalProps> = ({
  isOpen,
  onClose,
  invoiceToPreload,
  onSaveInvoice,
  onIssueReceipt,
  users = {},
  schedules = {},
  receipts = [],
  activeBranch = 'johar',
  onShowToast,
  theme,
}) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const [receiptData, setReceiptData] = useState<DualReceiptData>(() => {
    const saved = localStorage.getItem('th_dual_receipt_template_v1');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const migratedGrn = parsed.grn || (parsed.receiptNo?.startsWith('GR-') ? parsed.receiptNo : 'GR-1001');
        const defaultPreset = activeBranch === 'pechs' ? SAMPLE_MUHAMMAD_TARIQ_RECEIPT : JOHAR_MAIN_RECEIPT_PRESET;
        return { ...defaultPreset, ...parsed, grn: migratedGrn, receiptNo: migratedGrn };
      } catch (e) {
        console.error(e);
      }
    }
    return activeBranch === 'pechs' ? SAMPLE_MUHAMMAD_TARIQ_RECEIPT : JOHAR_MAIN_RECEIPT_PRESET;
  });

  const [isEditing, setIsEditing] = useState<boolean>(true);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [issuedParentUser, setIssuedParentUser] = useState<UserAccount | null>(null);

  useEffect(() => {
    if (!isOpen || invoiceToPreload) return;
    if (activeBranch === 'all') return;
    const isCurrentJohar = receiptData.branchSubtitle.toLowerCase().includes('johar');
    if ((activeBranch === 'johar' && !isCurrentJohar) || (activeBranch === 'pechs' && isCurrentJohar)) {
      const preset = activeBranch === 'johar' ? JOHAR_MAIN_RECEIPT_PRESET : SAMPLE_MUHAMMAD_TARIQ_RECEIPT;
      setReceiptData((prev) => ({
        ...prev,
        branchName: preset.branchName,
        branchSubtitle: preset.branchSubtitle,
        bankName: preset.bankName,
        accTitle: preset.accTitle,
        accountNo: preset.accountNo,
        iban: preset.iban,
        contactNo: preset.contactNo,
      }));
    }
  }, [isOpen, activeBranch, invoiceToPreload]);

  // If an invoice was passed to preload
  useEffect(() => {
    if (invoiceToPreload) {
      const preGrn = normalizeGrn(invoiceToPreload.grn || invoiceToPreload.mrNumber) || 'GR-1001';
      setReceiptData((prev) => ({
        ...prev,
        grn: preGrn,
        receiptNo: preGrn,
        date: invoiceToPreload.date.toUpperCase(),
        receivedFrom: invoiceToPreload.patientName,
        studentName: invoiceToPreload.patientName,
        amountPaid: `Rs. ${invoiceToPreload.paidAmount.toLocaleString()}/-`,
        paymentMode: invoiceToPreload.paymentMethod,
        description: `${invoiceToPreload.service} (${preGrn})`,
        branchSubtitle:
          invoiceToPreload.branch === 'johar'
            ? 'Johar Branch (Main Branch & Head Office) | Professional Therapy & Rehabilitation Services'
            : 'P.E.C.H.S Branch, Karachi | Professional Therapy & Rehabilitation Services',
        sessionTimetable: [
          {
            id: 'row-1',
            sessionType: invoiceToPreload.service,
            therapistName: invoiceToPreload.therapist,
            scheduledDays: 'MON & FRI',
            timings: '11:00 AM - 11:45 AM',
          },
        ],
      }));
    }
  }, [invoiceToPreload]);

  if (!isOpen) return null;

  // Handlers for modifying receipt fields
  const handleFieldChange = (field: keyof DualReceiptData, val: any) => {
    setReceiptData((prev) => ({
      ...prev,
      [field]: val,
    }));
  };

  const handleTimetableChange = (id: string, field: keyof ReceiptTimetableRow, val: string) => {
    setReceiptData((prev) => ({
      ...prev,
      sessionTimetable: prev.sessionTimetable.map((row) =>
        row.id === id ? { ...row, [field]: val } : row
      ),
    }));
  };

  const handleAddTimetableRow = () => {
    const newId = `row-${generateUUID().slice(0, 8)}`;
    setReceiptData((prev) => ({
      ...prev,
      sessionTimetable: [
        ...prev.sessionTimetable,
        {
          id: newId,
          sessionType: 'Physical Therapy (PT)',
          therapistName: 'Ms. Iqra',
          scheduledDays: 'TUE & THU',
          timings: '12:00 PM - 12:45 PM',
        },
      ],
    }));
  };

  const handleRemoveTimetableRow = (id: string) => {
    if (receiptData.sessionTimetable.length <= 1) {
      if (onShowToast) onShowToast('Receipt must have at least one session row.', 'info');
      return;
    }
    setReceiptData((prev) => ({
      ...prev,
      sessionTimetable: prev.sessionTimetable.filter((r) => r.id !== id),
    }));
  };

  // Generate a brand new blank receipt with auto-incremented GRN
  const handleGenerateNewReceipt = () => {
    const today = new Date();
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const formattedDate = `${String(today.getDate()).padStart(2, '0')}-${months[today.getMonth()]}-${today.getFullYear()}`;
    const nextGrn = generateNextGrn(receipts, {}, users, 1005);
    const branchPreset = activeBranch === 'pechs' ? SAMPLE_MUHAMMAD_TARIQ_RECEIPT : JOHAR_MAIN_RECEIPT_PRESET;

    setIssuedParentUser(null);
    setReceiptData({
      grn: nextGrn,
      receiptNo: nextGrn,
      date: formattedDate,
      receivedFrom: '',
      studentName: '',
      parentPhone: '',
      amountPaid: 'Rs. 0/-',
      paymentMode: 'Cash',
      description: 'Therapy Fee (Monthly Sessions)',
      branchName: branchPreset.branchName,
      branchSubtitle: branchPreset.branchSubtitle,
      sessionTimetable: [
        {
          id: `row-${generateUUID().slice(0, 8)}`,
          sessionType: 'Speech Therapy (ST)',
          therapistName: activeBranch === 'pechs' ? 'Ms. Sana' : 'Ms. Shawana',
          scheduledDays: 'MON & WED',
          timings: '10:00 AM - 10:45 AM',
        },
      ],
      bankName: branchPreset.bankName,
      accTitle: branchPreset.accTitle,
      accountNo: branchPreset.accountNo,
      iban: branchPreset.iban,
      contactNo: branchPreset.contactNo,
      stampText: 'OFFICIAL STAMP',
      signatureTitle: 'Authorized Signature: __________________',
    });
    setIsEditing(true);
    if (onShowToast) onShowToast(`Generated new blank receipt for ${nextGrn}! Ready to fill and print.`, 'success');
  };

  const handleSaveAsDefault = () => {
    localStorage.setItem('th_dual_receipt_template_v1', JSON.stringify(receiptData));
    if (onShowToast) onShowToast('Receipt details saved as clinic default preset!', 'success');
  };

  const handleLoadSample = () => {
    setReceiptData(SAMPLE_MUHAMMAD_TARIQ_RECEIPT);
    if (onShowToast) onShowToast('Loaded sample from Muhammad Tariq photo!', 'info');
  };

  const handleLoadJoharPreset = () => {
    setReceiptData(JOHAR_MAIN_RECEIPT_PRESET);
    if (onShowToast) onShowToast('Switched to Johar Main Branch template!', 'info');
  };

  const handleLoadPechsPreset = () => {
    setReceiptData(SAMPLE_MUHAMMAD_TARIQ_RECEIPT);
    if (onShowToast) onShowToast('Switched to PECHS Campus template!', 'info');
  };

  const activeGrn = normalizeGrn(receiptData.grn || receiptData.receiptNo) || 'GR-1001';

  const toCanonicalRecord = (): DualReceiptRecord => {
    const isJohar = receiptData.branchSubtitle.toLowerCase().includes('johar');
    return {
      id: `rcpt-${activeGrn}-${generateUUID().slice(0, 8)}`,
      grn: activeGrn,
      receiptNo: activeGrn,
      date: receiptData.date,
      receivedFrom: receiptData.receivedFrom || 'Patient Name',
      studentName: receiptData.studentName || receiptData.receivedFrom || 'Patient Name',
      parentPhone: receiptData.parentPhone || '',
      amountPaid: receiptData.amountPaid,
      paymentMode: receiptData.paymentMode,
      description: receiptData.description,
      branchId: isJohar ? 'johar' : 'pechs',
      branchName: receiptData.branchName,
      branchSubtitle: receiptData.branchSubtitle,
      sessionTimetable: receiptData.sessionTimetable,
      bankName: receiptData.bankName,
      accTitle: receiptData.accTitle,
      accountNo: receiptData.accountNo,
      iban: receiptData.iban,
      contactNo: receiptData.contactNo,
      stampText: receiptData.stampText,
      signatureTitle: receiptData.signatureTitle,
      createdAt: new Date().toISOString(),
    };
  };

  const existingParentUser =
    issuedParentUser ||
    (Object.values(users) as UserAccount[]).find(
      (u) => u.role === 'parent' && normalizeGrn(u.grn || u.username) === activeGrn
    ) ||
    null;

  const liveSessions = buildClientLiveSchedule({
    grn: activeGrn,
    studentName: receiptData.studentName || receiptData.receivedFrom,
    guardianName: receiptData.receivedFrom,
    schedules,
    receipts: [toCanonicalRecord()],
  });

  const whatsAppMsg = buildParentWhatsAppMessage({
    receipt: toCanonicalRecord(),
    parentUser: existingParentUser,
    liveSessions,
  });

  const whatsAppHref = buildWhatsAppUrl(receiptData.parentPhone, whatsAppMsg);

  // Robust Print Handler with immediate feedback and automatic pop-out/download fallback
  const handlePrintBothCopies = () => {
    setIsPrinting(true);
    if (onShowToast) onShowToast('Preparing 2-in-1 Dual Receipt A4 print sheet...', 'info');

    const resetTimer = setTimeout(() => {
      setIsPrinting(false);
    }, 3000);

    try {
      const rec = toCanonicalRecord();
      executeDualReceiptPrint(rec, {
        mode: 'both',
        onSuccess: (method) => {
          clearTimeout(resetTimer);
          setIsPrinting(false);
          if (onShowToast) {
            onShowToast(
              method === 'popout'
                ? 'Opened standalone A4 Print Preview window!'
                : 'Print dialog launched successfully for 2-in-1 Dual Receipt!',
              'success'
            );
          }
        },
        onPopupBlocked: () => {
          clearTimeout(resetTimer);
          setIsPrinting(false);
          if (onShowToast) {
            onShowToast('Pop-up print window was blocked — downloaded printable HTML slip backup.', 'info');
          }
          downloadReceiptHtmlFile(rec, 'both');
        },
        onError: (err) => {
          clearTimeout(resetTimer);
          setIsPrinting(false);
          console.warn('Native print dialog unavailable, triggering download slip:', err);
          if (onShowToast) onShowToast('Downloading printable slip HTML file...', 'info');
          downloadReceiptHtmlFile(rec, 'both');
        },
      });
    } catch (e) {
      clearTimeout(resetTimer);
      setIsPrinting(false);
      console.warn('Print trigger fallback to HTML download:', e);
      handleOpenPrintView();
    }
  };

  // Download / View printable HTML page
  const handleOpenPrintView = () => {
    const rec = toCanonicalRecord();
    downloadReceiptHtmlFile(rec, 'both');
    if (onShowToast) onShowToast('Printable slip file ready!', 'success');
  };

  // Save to ERP Invoices list + Issue Receipt for Parent Portal automation
  const handleSaveToErpInvoices = () => {
    const rec = toCanonicalRecord();
    const numericAmount = parseInt(receiptData.amountPaid.replace(/[^0-9]/g, ''), 10) || 0;
    const isJohar = receiptData.branchSubtitle.toLowerCase().includes('johar');
    const cleanNum = activeGrn.replace(/^GR-/i, '');
    const newInvoice: ErpInvoice = {
      id: `inv-${generateUUID().slice(0, 8)}`,
      invoiceNumber: `TH-INV-2026-${cleanNum}`,
      patientName: receiptData.receivedFrom || 'Patient Name',
      grn: activeGrn,
      mrNumber: activeGrn,
      branch: isJohar ? 'johar' : 'pechs',
      service: receiptData.sessionTimetable[0]?.sessionType || 'Therapeutic Session',
      therapist: receiptData.sessionTimetable[0]?.therapistName || 'Staff Specialist',
      amount: numericAmount,
      paidAmount: numericAmount,
      status: 'paid',
      date: new Date().toISOString().split('T')[0],
      paymentMethod: (receiptData.paymentMode.toLowerCase().includes('online') || receiptData.paymentMode.toLowerCase().includes('bank')
        ? 'Bank Transfer'
        : receiptData.paymentMode.toLowerCase().includes('jazz')
        ? 'JazzCash'
        : receiptData.paymentMode.toLowerCase().includes('easy')
        ? 'EasyPaisa'
        : receiptData.paymentMode.toLowerCase().includes('card')
        ? 'Card'
        : 'Cash') as ErpInvoice['paymentMethod'],
      notes: receiptData.description,
    };

    if (onSaveInvoice) {
      onSaveInvoice(newInvoice);
    } else {
      try {
        const stored = localStorage.getItem('th_erp_invoices_v1') || localStorage.getItem('therapy_hub_erp_invoices_v1');
        const list: ErpInvoice[] = stored ? JSON.parse(stored) : [];
        list.unshift(newInvoice);
        localStorage.setItem('th_erp_invoices_v1', JSON.stringify(list));
      } catch (e) {
        console.error(e);
      }
    }

    if (onIssueReceipt && receiptData.receivedFrom.trim()) {
      const res = onIssueReceipt(rec);
      if (res && res.parentUser) {
        setIssuedParentUser(res.parentUser);
      }
    }

    if (onShowToast) onShowToast(`Receipt ${activeGrn} saved & synced to Parent Portal!`, 'success');
  };

  // Sub-component: Single Receipt Card (Office Copy or Client Copy) matching attached photo
  const SingleReceiptCard = ({ copyType }: { copyType: 'OFFICE COPY' | 'CLIENT COPY' }) => (
    <div className="w-full bg-white text-black p-3.5 sm:p-4 border-2 border-black rounded-2xl flex flex-col justify-between shadow-xs select-text">
      {/* Header Container (Non-overlapping 3-col grid on sm+, stacked badge on narrow screens) */}
      <div className="flex flex-col items-center text-center">
        <div className="w-full flex flex-col sm:grid sm:grid-cols-[1fr_auto_1fr] items-center sm:items-start gap-1.5">
          <div className="hidden sm:block" />
          <div className="order-2 sm:order-none flex justify-center">
            <div className="bg-[#003884] text-white px-5 sm:px-8 py-1.5 rounded-xl flex flex-col items-center justify-center shadow-xs">
              <TherapyHubHousesLogo />
              <span className="text-[#facc15] font-black text-[9px] sm:text-[10.5px] tracking-wide uppercase mt-1 whitespace-nowrap">
                All Therapies Under One Roof
              </span>
            </div>
          </div>
          <div className="order-1 sm:order-none w-full sm:w-auto flex justify-end">
            <span className="bg-black text-white text-[10px] sm:text-[11px] font-black tracking-wider px-3 py-1 rounded-sm uppercase inline-block shadow-xs whitespace-nowrap">
              {copyType}
            </span>
          </div>
        </div>

        {/* Big Bold Green Clinic Title */}
        <h2 className="text-[#157347] font-black text-2xl sm:text-3xl tracking-wider uppercase mt-1 font-serif">
          {isEditing ? (
            <input
              type="text"
              value={receiptData.branchName}
              onChange={(e) => handleFieldChange('branchName', e.target.value)}
              className="text-center font-black text-[#157347] tracking-wider uppercase bg-emerald-50/50 border-b border-dashed border-emerald-400 focus:outline-none w-full max-w-sm"
              title="Click to edit clinic title"
            />
          ) : (
            receiptData.branchName
          )}
        </h2>

        {/* Subtitle / Branch Address */}
        <div className="text-[10px] sm:text-[11px] font-bold text-black mt-0.5 max-w-xl">
          {isEditing ? (
            <input
              type="text"
              value={receiptData.branchSubtitle}
              onChange={(e) => handleFieldChange('branchSubtitle', e.target.value)}
              className="text-center font-bold text-black bg-emerald-50/50 border-b border-dashed border-emerald-400 focus:outline-none w-full"
              title="Click to edit branch name & address"
            />
          ) : (
            receiptData.branchSubtitle
          )}
        </div>
      </div>

      {/* Top Metadata Box (Receipt No, Date, Received From, Amount Paid, Mode, Description) */}
      <div className="mt-2.5 border border-black rounded-xl p-2.5 bg-white text-xs font-semibold">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
          {/* Left Column */}
          <div className="space-y-1">
            {/* General Registration Number (GRN) */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">GENERAL REG. NO (GRN):</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.grn || receiptData.receiptNo}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setReceiptData((prev) => ({ ...prev, grn: val, receiptNo: val }));
                  }}
                  className="font-black text-[#0070c0] font-mono bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-[#0070c0] font-mono text-xs sm:text-sm">{receiptData.grn || receiptData.receiptNo}</span>
              )}
            </div>

            {/* Received From */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">RECEIVED FROM:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.receivedFrom}
                  placeholder="Patient Name (e.g. Mr. Muhammad Tariq)"
                  onChange={(e) => handleFieldChange('receivedFrom', e.target.value)}
                  className="font-black text-black bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black">{receiptData.receivedFrom || '—'}</span>
              )}
            </div>

            {/* Payment Mode */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">PAYMENT MODE:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.paymentMode}
                  onChange={(e) => handleFieldChange('paymentMode', e.target.value)}
                  placeholder="Cash / Online / Cheque"
                  className="font-black text-black bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black">{receiptData.paymentMode}</span>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-1">
            {/* Date */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">DATE:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.date}
                  onChange={(e) => handleFieldChange('date', e.target.value)}
                  className="font-black text-black bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black">{receiptData.date}</span>
              )}
            </div>

            {/* Amount Paid */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">AMOUNT PAID:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.amountPaid}
                  onChange={(e) => handleFieldChange('amountPaid', e.target.value)}
                  className="font-black text-black bg-emerald-50/80 border-b border-emerald-500 px-1 py-0.5 rounded text-xs focus:outline-none flex-1 font-mono"
                />
              ) : (
                <span className="font-black text-black font-mono text-xs sm:text-sm">{receiptData.amountPaid}</span>
              )}
            </div>

            {/* Description */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">DESCRIPTION:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.description}
                  onChange={(e) => handleFieldChange('description', e.target.value)}
                  className="font-black text-black bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black">{receiptData.description}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SESSION TIMETABLE Section */}
      <div className="mt-2.5">
        <div className="flex items-center justify-between mb-1">
          <span className="font-black text-black text-[11px] sm:text-xs uppercase tracking-wider">
            SESSION TIMETABLE
          </span>
          {isEditing && (
            <button
              type="button"
              onClick={handleAddTimetableRow}
              className="no-print text-[10px] font-bold bg-black text-white hover:bg-slate-800 px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Add Session Row</span>
            </button>
          )}
        </div>

        <div className="w-full border border-black overflow-x-auto">
          <table className="w-full text-left text-xs text-black border-collapse min-w-[440px]">
            <thead>
              <tr className="bg-black text-white text-[10px] sm:text-[11px] font-black uppercase tracking-wider">
                <th className="py-1 px-3 border-r border-black w-2/6">SESSION TYPE</th>
                <th className="py-1 px-3 border-r border-black w-1/4">THERAPIST NAME</th>
                <th className="py-1 px-3 border-r border-black w-1/5">SCHEDULED DAYS</th>
                <th className="py-1 px-3 w-1/4">TIMINGS</th>
                {isEditing && <th className="no-print py-1 px-2 w-10 text-center">ACTION</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-black font-bold text-[11px] sm:text-xs">
              {receiptData.sessionTimetable.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  {/* Session Type */}
                  <td className="py-1 px-3 border-r border-black">
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.sessionType}
                        onChange={(e) => handleTimetableChange(row.id, 'sessionType', e.target.value)}
                        className="w-full font-bold bg-transparent border-b border-dotted border-slate-400 focus:outline-none text-xs"
                      />
                    ) : (
                      row.sessionType
                    )}
                  </td>
                  {/* Therapist Name */}
                  <td className="py-1 px-3 border-r border-black">
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.therapistName}
                        onChange={(e) =>
                          handleTimetableChange(row.id, 'therapistName', e.target.value)
                        }
                        className="w-full font-bold bg-transparent border-b border-dotted border-slate-400 focus:outline-none text-xs"
                      />
                    ) : (
                      row.therapistName
                    )}
                  </td>
                  {/* Scheduled Days */}
                  <td className="py-1 px-3 border-r border-black">
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.scheduledDays}
                        onChange={(e) =>
                          handleTimetableChange(row.id, 'scheduledDays', e.target.value)
                        }
                        className="w-full font-bold bg-transparent border-b border-dotted border-slate-400 focus:outline-none text-xs uppercase"
                      />
                    ) : (
                      <span className="uppercase">{row.scheduledDays}</span>
                    )}
                  </td>
                  {/* Timings */}
                  <td className="py-1 px-3 font-mono">
                    {isEditing ? (
                      <input
                        type="text"
                        value={row.timings}
                        onChange={(e) => handleTimetableChange(row.id, 'timings', e.target.value)}
                        className="w-full font-bold font-mono bg-transparent border-b border-dotted border-slate-400 focus:outline-none text-xs"
                      />
                    ) : (
                      row.timings
                    )}
                  </td>
                  {/* Delete button (only in edit mode on screen) */}
                  {isEditing && (
                    <td className="no-print py-1 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveTimetableRow(row.id)}
                        className="text-rose-600 hover:text-rose-800 p-0.5 rounded cursor-pointer"
                        title="Delete row"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bank & Account Details Box */}
      <div className="mt-2.5 border border-black rounded-xl p-2.5 bg-white text-xs font-semibold">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
          {/* Left Column */}
          <div className="space-y-1">
            {/* Bank Name */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">BANK NAME:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.bankName}
                  onChange={(e) => handleFieldChange('bankName', e.target.value)}
                  className="font-black text-black bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black">{receiptData.bankName}</span>
              )}
            </div>

            {/* Account No */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">ACCOUNT NO:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.accountNo}
                  onChange={(e) => handleFieldChange('accountNo', e.target.value)}
                  className="font-black text-black font-mono bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black font-mono">{receiptData.accountNo}</span>
              )}
            </div>

            {/* Contact No */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">CONTACT NO:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.contactNo}
                  onChange={(e) => handleFieldChange('contactNo', e.target.value)}
                  className="font-black text-black bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black">{receiptData.contactNo}</span>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-1">
            {/* Acc Title */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">ACC TITLE:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.accTitle}
                  onChange={(e) => handleFieldChange('accTitle', e.target.value)}
                  className="font-black text-black bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black">{receiptData.accTitle}</span>
              )}
            </div>

            {/* IBAN */}
            <div className="flex items-center gap-1.5">
              <span className="font-black text-black tracking-wide shrink-0">IBAN:</span>
              {isEditing ? (
                <input
                  type="text"
                  value={receiptData.iban}
                  onChange={(e) => handleFieldChange('iban', e.target.value)}
                  className="font-black text-black font-mono bg-blue-50/60 border-b border-blue-400 px-1 py-0.5 rounded text-xs focus:outline-none flex-1"
                />
              ) : (
                <span className="font-black text-black font-mono">{receiptData.iban}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Official Stamp & Authorized Signature Footer */}
      <div className="mt-2.5 pt-0.5 flex items-center justify-between">
        {/* Stamp Box */}
        <div className="border-2 border-dashed border-black rounded-xl px-5 py-1.5 text-center inline-block">
          <span className="text-[10px] font-black uppercase tracking-wider text-black">
            {receiptData.stampText}
          </span>
        </div>

        {/* Signature */}
        <div className="text-right">
          <span className="font-bold text-xs text-black">
            {receiptData.signatureTitle}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="dual-receipt-modal-container dual-receipt-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className={`dual-receipt-modal-card border rounded-3xl w-full max-w-5xl shadow-2xl flex flex-col max-h-[96vh] overflow-hidden ${
        isLight
          ? 'bg-slate-50 border-slate-300 text-slate-900'
          : 'bg-slate-900 border-slate-700/80 text-white'
      }`}>
        {/* Top Control Bar (Never Printed) */}
        <div className={`no-print p-4 sm:p-5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-950/90 border-slate-800 text-white'
        }`}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/30">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className={`text-base sm:text-lg font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Official Dual Receipt Maker (2-in-1 A4 Slip)
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                    isLight
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  OFFICE & CLIENT COPY
                </span>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-600 font-medium' : 'text-slate-400'}`}>
                100% matches your uploaded slip • Instant printing & auto-synchronized
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Generate New Blank Receipt */}
            <button
              type="button"
              onClick={handleGenerateNewReceipt}
              className="px-3.5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white flex items-center gap-1.5 shadow-md shadow-cyan-950/50 cursor-pointer"
              title="Generate a brand new blank receipt with auto-incremented receipt #"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ New Receipt</span>
            </button>

            {/* Toggle Edit Mode */}
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                isEditing
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md'
                  : isLight
                  ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
              }`}
              title="Toggle inline editing on the receipt"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditing ? 'Editing Enabled' : 'Preview Mode'}</span>
            </button>

            {/* Load Muhammad Tariq Sample */}
            <button
              type="button"
              onClick={handleLoadSample}
              className={`px-2.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Load exact data from Muhammad Tariq photo"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Photo Sample</span>
            </button>

            {/* Branch Presets */}
            <button
              type="button"
              onClick={handleLoadJoharPreset}
              className={`px-2.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Switch to Johar Main Branch details"
            >
              <Building className="w-3.5 h-3.5 text-cyan-500" />
              <span className="hidden sm:inline">Johar</span>
            </button>

            <button
              type="button"
              onClick={handleLoadPechsPreset}
              className={`px-2.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Switch to PECHS Campus details"
            >
              <Building2 className="w-3.5 h-3.5 text-indigo-500" />
              <span className="hidden sm:inline">PECHS</span>
            </button>

            {/* Save Template */}
            <button
              type="button"
              onClick={handleSaveAsDefault}
              className={`px-2.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Save current bank and clinic info as default"
            >
              <Save className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden md:inline">Save Preset</span>
            </button>

            {/* Save to ERP Invoices */}
            <button
              type="button"
              onClick={handleSaveToErpInvoices}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 shadow-md shadow-indigo-950/50 cursor-pointer"
              title="Save this fee receipt to Clinic ERP Billing records"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Save to Billing</span>
            </button>

            {/* Download Slip View */}
            <button
              type="button"
              onClick={handleOpenPrintView}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Download clean printable HTML slip"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              <span className="hidden sm:inline">Download Slip</span>
            </button>

            {/* PRINT DUAL RECEIPT BUTTON */}
            <button
              type="button"
              onClick={handlePrintBothCopies}
              disabled={isPrinting}
              className="px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white flex items-center gap-2 shadow-lg shadow-emerald-950/60 cursor-pointer"
              title="Print both Office Copy & Client Copy on 1 A4 Page"
            >
              <Printer className="w-4 h-4" />
              <span>{isPrinting ? 'Printing...' : 'Print Dual Receipt (1 Page)'}</span>
            </button>

            {/* Close Modal */}
            <button
              type="button"
              onClick={onClose}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Informative helper banner & Parent WhatsApp Phone Bar */}
        <div className={`no-print px-5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 border-b ${
          isLight
            ? 'bg-cyan-50 border-cyan-200 text-cyan-900'
            : 'bg-cyan-950/40 border-cyan-800/40 text-cyan-300'
        }`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-500" />
            <span>
              <strong>GRN & Live Editing:</strong> Click any field to edit.
            </span>
            <input
              type="text"
              value={receiptData.parentPhone || ''}
              onChange={(e) => handleFieldChange('parentPhone', e.target.value)}
              placeholder="Parent WhatsApp (e.g. 0333-3510743)"
              className={`px-2.5 py-1 rounded-lg border text-xs font-mono focus:outline-none ${
                isLight ? 'bg-white border-cyan-300 text-slate-900' : 'bg-slate-950 border-cyan-700 text-white'
              }`}
            />
            {existingParentUser && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border font-mono text-[11px] ${
                  isLight
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                }`}
              >
                <KeyRound className="w-3 h-3" /> {activeGrn} / {existingParentUser.pass}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <a
              href={whatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (onIssueReceipt && receiptData.receivedFrom.trim()) {
                  const res = onIssueReceipt(toCanonicalRecord());
                  if (res && res.parentUser) setIssuedParentUser(res.parentUser);
                }
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-sm"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Send via WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={async () => {
                if (onIssueReceipt && receiptData.receivedFrom.trim()) {
                  const res = onIssueReceipt(toCanonicalRecord());
                  if (res && res.parentUser) setIssuedParentUser(res.parentUser);
                }
                const ok = await copyTextToClipboard(whatsAppMsg);
                if (onShowToast) {
                  onShowToast(ok ? 'Copied Credentials & Schedule to clipboard!' : 'Unable to copy automatically', ok ? 'success' : 'error');
                }
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 cursor-pointer ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-cyan-300 text-cyan-900'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Credentials & Schedule</span>
            </button>
          </div>
        </div>

        {/* Scrollable Receipt Preview Container */}
        <div className={`flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center ${
          isLight ? 'bg-slate-200/60' : 'bg-slate-950/60'
        }`}>
          {/* A4 Sheet Container matching aspect ratio */}
          <div
            id="dual-receipt-print-wrapper"
            className="receipt-print-area w-full max-w-3xl bg-white text-black rounded-3xl p-4 sm:p-7 shadow-2xl space-y-3"
            style={{
              fontFamily: '"Segoe UI", Roboto, Helvetica, Arial, sans-serif',
            }}
          >
            {/* 1. TOP COPY: OFFICE COPY */}
            <SingleReceiptCard copyType="OFFICE COPY" />

            {/* 2. MIDDLE CUT LINE WITH SCISSORS */}
            <div className="relative py-1 flex items-center justify-center">
              <div className="w-full border-t-2 border-dashed border-slate-500" />
              <span className="absolute bg-white px-3 font-mono font-bold text-xs text-slate-700 tracking-widest flex items-center gap-1.5 uppercase select-none">
                <Scissors className="w-3.5 h-3.5 text-slate-800" />
                <span>CUT HERE</span>
              </span>
            </div>

            {/* 3. BOTTOM COPY: CLIENT COPY */}
            <SingleReceiptCard copyType="CLIENT COPY" />
          </div>
        </div>

        {/* Bottom Bar: Print Button & Quick Tips */}
        <div className={`no-print p-4 border-t flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0 ${
          isLight ? 'border-slate-200 bg-white text-slate-900' : 'border-slate-800 bg-slate-900/90 text-white'
        }`}>
          <div className={`text-xs flex items-center gap-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Both copies print on a single A4 page with GRN & isolated document styling.</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleOpenPrintView}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                isLight
                  ? 'text-cyan-800 bg-cyan-50 border-cyan-200 hover:bg-cyan-100'
                  : 'text-cyan-300 bg-cyan-950/40 border-cyan-800/40 hover:bg-cyan-900/40'
              }`}
              title="Download clean HTML slip to print directly in new tab"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Slip</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isLight
                  ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border-slate-300'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800 border-slate-700'
              }`}
            >
              Close
            </button>
            <button
              type="button"
              id="btnPrintDualReceiptNow"
              onClick={handlePrintBothCopies}
              disabled={isPrinting}
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-95 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>{isPrinting ? 'Opening Print Dialog...' : 'Print Dual Receipt Now'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
