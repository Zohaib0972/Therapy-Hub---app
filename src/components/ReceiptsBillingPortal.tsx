import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  Printer,
  Download,
  Plus,
  Trash2,
  Search,
  RefreshCw,
  Save,
  Copy,
  FileSpreadsheet,
  Image as ImageIcon,
  Eye,
  Edit,
  AlertCircle,
  MessageCircle,
  KeyRound,
  EyeOff,
  Megaphone,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import {
  DualReceiptRecord,
  ReceiptTimetableRow,
  PortalTheme,
  BranchId,
  ClientProfile,
  ClinicAnnouncement,
  UserAccount,
  ScheduleMap,
  normalizeBranchId,
} from '../types';
import {
  executeDualReceiptPrint,
  downloadReceiptHtmlFile,
  downloadReceiptAsJpg,
  downloadReceiptRecordAsJpg,
  exportReceiptsToExcel,
  ReceiptPrintMode,
} from '../utils/printReceiptUtils';
import {
  normalizeGrn,
  generateNextGrn,
  findExistingGrnForClient,
  migrateReceiptsToGrn,
  generateSecureParentPassword,
  buildClientLiveSchedule,
  buildParentWhatsAppMessage,
  buildWhatsAppUrl,
  copyTextToClipboard,
  extractGrnNumber,
} from '../utils/grnUtils';
import { generateUUID } from '../utils/offlineStorage';

interface ReceiptsBillingPortalProps {
  theme?: PortalTheme;
  activeBranch?: BranchId;
  onShowToast?: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onRequestConfirm?: (title: string, message: string, onConfirm: () => void) => void;
  availableTherapists?: Array<{ name: string; dept?: string; branch?: string }>;
  knownPatients?: string[];
  receipts?: DualReceiptRecord[];
  clientProfiles?: Record<string, ClientProfile>;
  users?: Record<string, UserAccount>;
  schedules?: ScheduleMap;
  announcements?: ClinicAnnouncement[];
  currentUser?: UserAccount;
  onIssueReceipt?: (
    receipt: DualReceiptRecord
  ) => { receipt: DualReceiptRecord; parentUser: UserAccount; isNewAccount: boolean } | void;
  onDeleteReceipt?: (receiptId: string) => void;
  onResetParentPassword?: (grn: string) => UserAccount | null;
  onSaveAnnouncement?: (announcement: ClinicAnnouncement) => void;
  onDeleteAnnouncement?: (announcementId: string) => void;
}

const STORAGE_KEY_RECEIPTS = 'therapy_hub_receipts_records_v1';
const STORAGE_KEY_NEXT_NUM = 'therapy_hub_next_receipt_no_v1';
const STORAGE_KEY_LOCAL_ANNOUNCEMENTS = 'therapy_hub_announcements_v1';

const INITIAL_RECEIPTS_SEED: DualReceiptRecord[] = [
  {
    id: 'rcpt-1001',
    grn: 'GR-1001',
    receiptNo: 'GR-1001',
    date: '24-SEP-2026',
    prefix: 'Mr.',
    receivedFrom: 'Muhammad Tariq',
    studentName: 'Muhammad Tariq',
    parentPhone: '0333-3510743',
    billingMonth: 'September 2026',
    amountPaid: 'Rs. 60,000/-',
    paymentMode: 'Cash',
    description: 'Therapy Fee (24 Sessions / Month)',
    branchId: 'pechs',
    branchName: 'THERAPY HUB',
    branchSubtitle: 'P.E.C.H.S Branch, Karachi | Professional Therapy & Rehabilitation Services',
    sessionTimetable: [
      {
        id: 's-1',
        sessionType: 'Speech Therapy (ST)',
        therapistName: 'Ms. Sana',
        scheduledDays: 'MON & FRI',
        timings: '11:00 AM - 11:45 AM',
      },
      {
        id: 's-2',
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
    createdAt: '2026-09-24T10:30:00Z',
  },
  {
    id: 'rcpt-1002',
    grn: 'GR-1002',
    receiptNo: 'GR-1002',
    date: '20-SEP-2026',
    prefix: 'Master',
    receivedFrom: 'Hamza Ahmed',
    studentName: 'Hamza Ahmed',
    parentPhone: '0321-8291044',
    billingMonth: 'September 2026',
    amountPaid: 'Rs. 45,000/-',
    paymentMode: 'Bank Transfer',
    description: 'Sensory Integration & OT Program (16 Sessions)',
    branchId: 'johar',
    branchName: 'THERAPY HUB',
    branchSubtitle: 'Johar Branch (Main Branch & Head Office) | Professional Therapy & Rehabilitation Services',
    sessionTimetable: [
      {
        id: 's-1',
        sessionType: 'Occupational Therapy (OT)',
        therapistName: 'Ms. Shawana',
        scheduledDays: 'MON & WED',
        timings: '10:00 AM - 10:45 AM',
      },
      {
        id: 's-2',
        sessionType: 'Sensory Integration Therapy',
        therapistName: 'Ms. Hiba',
        scheduledDays: 'SAT',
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
    createdAt: '2026-09-20T11:15:00Z',
  },
  {
    id: 'rcpt-1003',
    grn: 'GR-1003',
    receiptNo: 'GR-1003',
    date: '18-SEP-2026',
    prefix: 'Baby',
    receivedFrom: 'Areesha Khan',
    studentName: 'Areesha Khan',
    parentPhone: '0300-2418890',
    billingMonth: 'September 2026',
    amountPaid: 'Rs. 35,000/-',
    paymentMode: 'Cash',
    description: 'Speech & Language Therapy (12 Sessions)',
    branchId: 'pechs',
    branchName: 'THERAPY HUB',
    branchSubtitle: 'P.E.C.H.S Branch, Karachi | Professional Therapy & Rehabilitation Services',
    sessionTimetable: [
      {
        id: 's-1',
        sessionType: 'Speech Therapy (ST)',
        therapistName: 'Ms. Sana',
        scheduledDays: 'TUE & THU',
        timings: '12:00 PM - 12:45 PM',
      },
    ],
    bankName: 'UBL P.E.C.H.S Block 2',
    accTitle: 'Syeda Raheela Mehmood',
    accountNo: '344466805',
    iban: 'PK86 UNIL 0109 0003 4446 6805',
    contactNo: '0333-3510743 / 0309-2361477',
    stampText: 'OFFICIAL STAMP',
    signatureTitle: 'Authorized Signature: __________________',
    createdAt: '2026-09-18T14:00:00Z',
  },
  {
    id: 'rcpt-1004',
    grn: 'GR-1004',
    receiptNo: 'GR-1004',
    date: '15-SEP-2026',
    prefix: 'Master',
    receivedFrom: 'Rayyan Siddiqui',
    studentName: 'Rayyan Siddiqui',
    parentPhone: '0312-9981203',
    billingMonth: 'September 2026',
    amountPaid: 'Rs. 50,000/-',
    paymentMode: 'JazzCash',
    description: 'Behavioral Therapy / ABA Program (20 Sessions)',
    branchId: 'johar',
    branchName: 'THERAPY HUB',
    branchSubtitle: 'Johar Branch (Main Branch & Head Office) | Professional Therapy & Rehabilitation Services',
    sessionTimetable: [
      {
        id: 's-1',
        sessionType: 'Behavioral Therapy (BT)',
        therapistName: 'Ms. Alizeh',
        scheduledDays: 'MON, WED & FRI',
        timings: '01:00 PM - 01:45 PM',
      },
    ],
    bankName: 'Meezan Bank Ltd, Johar Block 13',
    accTitle: 'Therapy Hub Johar Campus',
    accountNo: '02890104882190',
    iban: 'PK45 MEZN 0002 8901 0488 2190',
    contactNo: '0333-3510743 / 0321-8291044',
    stampText: 'OFFICIAL STAMP',
    signatureTitle: 'Authorized Signature: __________________',
    createdAt: '2026-09-15T09:45:00Z',
  },
];

const PECHS_BRANCH_CONFIG = {
  branchId: 'pechs' as const,
  branchName: 'THERAPY HUB',
  branchSubtitle: 'P.E.C.H.S Branch, Karachi | Professional Therapy & Rehabilitation Services',
  bankName: 'UBL P.E.C.H.S Block 2',
  accTitle: 'Syeda Raheela Mehmood',
  accountNo: '344466805',
  iban: 'PK86 UNIL 0109 0003 4446 6805',
  contactNo: '0333-3510743 / 0309-2361477',
};

const JOHAR_BRANCH_CONFIG = {
  branchId: 'johar' as const,
  branchName: 'THERAPY HUB',
  branchSubtitle: 'Johar Branch (Main Branch & Head Office) | Professional Therapy & Rehabilitation Services',
  bankName: 'Meezan Bank Ltd, Johar Block 13',
  accTitle: 'Therapy Hub Johar Campus',
  accountNo: '02890104882190',
  iban: 'PK45 MEZN 0002 8901 0488 2190',
  contactNo: '0333-3510743 / 0321-8291044',
};

const SESSION_TYPES = [
  'Speech Therapy (ST)',
  'Occupational Therapy (OT)',
  'Physical Therapy (PT)',
  'Sensory Integration Therapy',
  'Behavioral Therapy / ABA',
  'Clinical Psychology / Psychotherapy',
  'Special Education Support',
  'Pediatric Early Intervention',
  'Remedial Therapy',
];

const PAYMENT_MODES = ['Cash', 'Bank Transfer', 'JazzCash', 'EasyPaisa', 'Card', 'Cheque'];
const PREFIX_OPTIONS = ['Mr.', 'Ms.', 'Master', 'Baby', 'Dr.', 'Mrs.'];

const TherapyHubHousesLogo: React.FC = () => (
  <div className="flex items-end gap-1.5 justify-center">
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#00bcda]" />
      <div className="w-3 h-2.5 bg-[#00bcda] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#22c55e]" />
      <div className="w-3 h-2.5 bg-[#22c55e] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#eab308]" />
      <div className="w-3 h-2.5 bg-[#eab308] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#f97316]" />
      <div className="w-3 h-2.5 bg-[#f97316] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
    <div className="flex flex-col items-center">
      <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[7px] border-b-[#ef4444]" />
      <div className="w-3 h-2.5 bg-[#ef4444] flex items-center justify-center">
        <div className="w-1 h-1 rounded-full bg-[#003884]" />
      </div>
    </div>
  </div>
);

function getReceiptBranchId(r?: DualReceiptRecord | null): 'johar' | 'pechs' {
  if (!r) return 'johar';
  if (r.branchId === 'johar' || r.branchId === 'pechs') return r.branchId;
  return (r.branchSubtitle || '').toLowerCase().includes('pechs') ||
    (r.branchSubtitle || '').toLowerCase().includes('p.e.c.h.s')
    ? 'pechs'
    : 'johar';
}

function parseAmountNumeric(val?: string | null): number {
  if (!val) return 0;
  const cleaned = String(val).replace(/,/g, '');
  const match = cleaned.match(/\d+(?:\.\d+)?/);
  return match ? Math.max(0, Math.round(parseFloat(match[0]))) : 0;
}

function formatAmountPaidDisplay(val?: string | null): string {
  const raw = (val || '').trim();
  if (!raw) return 'Rs. 0/-';
  const num = parseAmountNumeric(raw);
  if (num === 0 && !/\d/.test(raw)) return raw;
  return `Rs. ${num.toLocaleString()}/-`;
}

function formatIsoDateToReceiptDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const mIdx = parseInt(m, 10) - 1;
  if (isNaN(mIdx) || mIdx < 0 || mIdx > 11) return isoDate;
  return `${d.padStart(2, '0')}-${months[mIdx]}-${y}`;
}

export const ReceiptsBillingPortal: React.FC<ReceiptsBillingPortalProps> = ({
  theme,
  activeBranch = 'johar',
  onShowToast,
  onRequestConfirm,
  availableTherapists = [],
  knownPatients = [],
  receipts: receiptsProp,
  clientProfiles = {},
  users = {},
  schedules = {},
  announcements: announcementsProp,
  currentUser,
  onIssueReceipt,
  onDeleteReceipt,
  onResetParentPassword,
  onSaveAnnouncement,
  onDeleteAnnouncement,
}) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';

  const [localReceipts, setLocalReceipts] = useState<DualReceiptRecord[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_RECEIPTS);
      if (stored) return migrateReceiptsToGrn(JSON.parse(stored));
    } catch (e) {
      console.error(e);
    }
    return INITIAL_RECEIPTS_SEED;
  });

  const receipts = receiptsProp ?? localReceipts;

  const [nextSeqNum, setNextSeqNum] = useState<number>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_NEXT_NUM);
      if (stored) {
        const parsed = parseInt(stored, 10);
        if (!isNaN(parsed) && parsed >= 1005) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return 1005;
  });

  useEffect(() => {
    const computedNext = extractGrnNumber(generateNextGrn(receipts, clientProfiles, users, 1005));
    if (computedNext && computedNext !== nextSeqNum) {
      setNextSeqNum(computedNext);
    }
  }, [receipts, clientProfiles, users, nextSeqNum]);

  useEffect(() => {
    if (receiptsProp) return;
    try {
      localStorage.setItem(STORAGE_KEY_RECEIPTS, JSON.stringify(localReceipts));
    } catch (e) {
      console.error('Failed to save receipts to localStorage', e);
    }
  }, [localReceipts, receiptsProp]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_NEXT_NUM, String(nextSeqNum));
    } catch (e) {
      console.error(e);
    }
  }, [nextSeqNum]);

  const [localAnnouncements, setLocalAnnouncements] = useState<ClinicAnnouncement[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_LOCAL_ANNOUNCEMENTS);
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return [];
  });
  const announcements = announcementsProp ?? localAnnouncements;

  const allKnownPatients = useMemo(() => {
    const set = new Set<string>();
    receipts.forEach((r) => {
      if (r.studentName?.trim()) set.add(r.studentName.trim());
      if (r.receivedFrom?.trim()) set.add(r.receivedFrom.trim());
    });
    (knownPatients || []).forEach((p) => {
      if (p?.trim()) set.add(p.trim());
    });
    return Array.from(set).sort();
  }, [receipts, knownPatients]);

  const branchScopedReceipts = useMemo(() => {
    if (activeBranch === 'all') return receipts;
    return receipts.filter((r) => getReceiptBranchId(r) === activeBranch);
  }, [receipts, activeBranch]);

  const [currentReceipt, setCurrentReceipt] = useState<DualReceiptRecord>(() => {
    if (activeBranch !== 'all') {
      const match = receipts.find((r) => getReceiptBranchId(r) === activeBranch);
      if (match) return match;
      const preset = activeBranch === 'johar' ? JOHAR_BRANCH_CONFIG : PECHS_BRANCH_CONFIG;
      return { ...(INITIAL_RECEIPTS_SEED[1] || INITIAL_RECEIPTS_SEED[0]), ...preset };
    }
    return receipts[0] || INITIAL_RECEIPTS_SEED[0];
  });

  const prevActiveBranchRef = useRef<BranchId>(activeBranch);
  const studentManuallyEditedRef = useRef<boolean>(false);

  const [activeDrawerTab, setActiveDrawerTab] = useState<'form' | 'database' | 'parents'>('form');
  const [printViewMode, setPrintViewMode] = useState<ReceiptPrintMode>('both');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMonthFilter] = useState('ALL');
  const [selectedPaymentModeFilter, setSelectedPaymentModeFilter] = useState('ALL');
  const [parentSearchQuery, setParentSearchQuery] = useState('');

  const [lastIssuedCreds, setLastIssuedCreds] = useState<{
    grn: string;
    parentUser: UserAccount;
    isNewAccount: boolean;
  } | null>(null);
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [revealedParentGrns, setRevealedParentGrns] = useState<Record<string, boolean>>({});
  const [noticeForm, setNoticeForm] = useState<{
    title: string;
    category: ClinicAnnouncement['category'];
    branch: BranchId;
    priority: ClinicAnnouncement['priority'];
    message: string;
  }>({
    title: '',
    category: 'Center Notice',
    branch: activeBranch || 'all',
    priority: 'normal',
    message: '',
  });

  const [isExportingJpg, setIsExportingJpg] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  const dualCopyContainerRef = useRef<HTMLDivElement>(null);
  const officeCopyCardRef = useRef<HTMLDivElement>(null);
  const clientCopyCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintViewMode('both');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  useEffect(() => {
    if (prevActiveBranchRef.current === activeBranch) return;
    prevActiveBranchRef.current = activeBranch;
    if (activeBranch === 'all') return;

    const targetPreset = activeBranch === 'johar' ? JOHAR_BRANCH_CONFIG : PECHS_BRANCH_CONFIG;
    setCurrentReceipt((prev) => {
      const currentIsBlankDraft = !prev.receivedFrom?.trim() && !prev.studentName?.trim();
      if (currentIsBlankDraft) {
        return { ...prev, ...targetPreset };
      }
      if (getReceiptBranchId(prev) !== activeBranch) {
        const branchMatch = receipts.find((r) => getReceiptBranchId(r) === activeBranch);
        if (branchMatch) {
          studentManuallyEditedRef.current = false;
          setLastIssuedCreds(null);
          return branchMatch;
        }
        return { ...prev, ...targetPreset };
      }
      return prev;
    });
  }, [activeBranch, receipts]);

  const getTodayFormatted = () => {
    const today = new Date();
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return `${String(today.getDate()).padStart(2, '0')}-${months[today.getMonth()]}-${today.getFullYear()}`;
  };

  const getBillingMonthFormatted = () => {
    const today = new Date();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    return `${monthNames[today.getMonth()]} ${today.getFullYear()}`;
  };

  const activeGrn =
    normalizeGrn(currentReceipt.grn || currentReceipt.receiptNo) ||
    generateNextGrn(receipts, clientProfiles, users, 1005);

  const activeParentUser: UserAccount | null = useMemo(() => {
    if (lastIssuedCreds && normalizeGrn(lastIssuedCreds.grn) === activeGrn) {
      return lastIssuedCreds.parentUser;
    }
    const found = (Object.values(users) as UserAccount[]).find(
      (u) => u.role === 'parent' && normalizeGrn(u.grn || u.username) === activeGrn
    );
    return found || null;
  }, [lastIssuedCreds, users, activeGrn]);

  const activeLiveSessions = useMemo(
    () =>
      buildClientLiveSchedule({
        grn: activeGrn,
        studentName: currentReceipt.studentName || currentReceipt.receivedFrom,
        guardianName: currentReceipt.receivedFrom,
        schedules,
        receipts: [currentReceipt, ...receipts],
        clientProfile: clientProfiles[activeGrn],
      }),
    [activeGrn, currentReceipt, schedules, receipts, clientProfiles]
  );

  const activeWhatsAppMsg = useMemo(
    () =>
      buildParentWhatsAppMessage({
        receipt: { ...currentReceipt, grn: activeGrn, receiptNo: activeGrn },
        parentUser: activeParentUser,
        liveSessions: activeLiveSessions,
      }),
    [currentReceipt, activeGrn, activeParentUser, activeLiveSessions]
  );

  const activeWhatsAppHref = useMemo(
    () => buildWhatsAppUrl(currentReceipt.parentPhone, activeWhatsAppMsg),
    [currentReceipt.parentPhone, activeWhatsAppMsg]
  );

  const handleSaveReceipt = (
    showNotification: boolean = true,
    receiptOverride?: DualReceiptRecord
  ): { receipt: DualReceiptRecord; parentUser: UserAccount } | null => {
    const target = receiptOverride || currentReceipt;
    const primaryName = (target.receivedFrom || target.studentName || '').trim();
    if (!primaryName) {
      if (showNotification && onShowToast) {
        onShowToast('Please enter Client / Student Name before saving.', 'error');
      }
      return null;
    }

    const matchedExistingGrn = findExistingGrnForClient(
      target.studentName || target.receivedFrom,
      target.parentPhone,
      receipts,
      clientProfiles
    );
    let finalGrn = normalizeGrn(target.grn || target.receiptNo);
    if (!finalGrn || !finalGrn.startsWith('GR-')) {
      finalGrn = matchedExistingGrn || generateNextGrn(receipts, clientProfiles, users, nextSeqNum);
    }

    const resolvedBranch = getReceiptBranchId(target);
    const canonicalReceipt: DualReceiptRecord = {
      ...target,
      grn: finalGrn,
      receiptNo: finalGrn,
      receivedFrom: (target.receivedFrom || '').trim() || primaryName,
      studentName: (target.studentName || target.receivedFrom || '').trim() || primaryName,
      parentPhone: (target.parentPhone || '').trim(),
      amountPaid: formatAmountPaidDisplay(target.amountPaid),
      sessionTimetable: Array.isArray(target.sessionTimetable) ? target.sessionTimetable : [],
      branchId: resolvedBranch,
      updatedAt: new Date().toISOString(),
      createdAt: target.createdAt || new Date().toISOString(),
    };

    setCurrentReceipt(canonicalReceipt);

    if (onIssueReceipt) {
      const result = onIssueReceipt(canonicalReceipt);
      if (result && result.parentUser) {
        setLastIssuedCreds({
          grn: finalGrn,
          parentUser: result.parentUser,
          isNewAccount: result.isNewAccount,
        });
        if (showNotification && onShowToast) {
          onShowToast(
            result.isNewAccount
              ? `Saved ${finalGrn} & auto-created Parent Portal login (${finalGrn} / ${result.parentUser.pass})!`
              : `Saved ${finalGrn} & updated Parent Portal schedule!`,
            'success'
          );
        }
        return { receipt: result.receipt, parentUser: result.parentUser };
      }
    }

    setLocalReceipts((prev) => {
      const existingIndex = prev.findIndex((r) => r.id === canonicalReceipt.id);
      if (existingIndex >= 0) {
        const copy = [...prev];
        copy[existingIndex] = canonicalReceipt;
        return copy;
      }
      return [canonicalReceipt, ...prev];
    });

    const fallbackParent: UserAccount = activeParentUser || {
      username: finalGrn.toLowerCase(),
      name: `${canonicalReceipt.studentName || canonicalReceipt.receivedFrom} (Parent)`,
      pass: generateSecureParentPassword(),
      role: 'parent',
      title: `Parent Portal • ${finalGrn}`,
      staffKey: '',
      grn: finalGrn,
      studentName: canonicalReceipt.studentName || canonicalReceipt.receivedFrom,
      guardianName: canonicalReceipt.receivedFrom,
      parentPhone: canonicalReceipt.parentPhone,
      branch: resolvedBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch',
    };
    setLastIssuedCreds({ grn: finalGrn, parentUser: fallbackParent, isNewAccount: !activeParentUser });

    if (showNotification && onShowToast) {
      onShowToast(`Receipt ${finalGrn} saved & Parent Portal credentials ready!`, 'success');
    }
    return { receipt: canonicalReceipt, parentUser: fallbackParent };
  };

  const handleCreateNewReceipt = (options?: { skipSaveCurrent?: boolean }) => {
    if (!options?.skipSaveCurrent && currentReceipt.receivedFrom?.trim()) {
      handleSaveReceipt(false);
    }

    const config = activeBranch === 'johar' ? JOHAR_BRANCH_CONFIG : PECHS_BRANCH_CONFIG;
    const nextGrn = generateNextGrn(receipts, clientProfiles, users, nextSeqNum);
    const numVal = extractGrnNumber(nextGrn) || nextSeqNum;

    const newRecord: DualReceiptRecord = {
      id: `rcpt-${generateUUID()}`,
      grn: nextGrn,
      receiptNo: nextGrn,
      date: getTodayFormatted(),
      prefix: 'Master',
      receivedFrom: '',
      studentName: '',
      parentPhone: '',
      billingMonth: getBillingMonthFormatted(),
      amountPaid: 'Rs. 0/-',
      paymentMode: 'Cash',
      description: 'Therapy Fee (Monthly Sessions)',
      branchId: config.branchId,
      branchName: config.branchName,
      branchSubtitle: config.branchSubtitle,
      sessionTimetable: [
        {
          id: `s-${generateUUID()}`,
          sessionType: 'Speech Therapy (ST)',
          therapistName: availableTherapists[0]?.name || 'Ms. Sana',
          scheduledDays: 'MON & WED',
          timings: '10:00 AM - 10:45 AM',
        },
      ],
      bankName: config.bankName,
      accTitle: config.accTitle,
      accountNo: config.accountNo,
      iban: config.iban,
      contactNo: config.contactNo,
      stampText: 'OFFICIAL STAMP',
      signatureTitle: 'Authorized Signature: __________________',
      createdAt: new Date().toISOString(),
    };

    studentManuallyEditedRef.current = false;
    setCurrentReceipt(newRecord);
    setLastIssuedCreds(null);
    setActiveDrawerTab('form');
    setPrintViewMode('both');
    setNextSeqNum(numVal + 1);

    if (onShowToast) {
      onShowToast(
        `Assigned new GRN ${nextGrn} (${config.branchId === 'johar' ? 'Johar Branch' : 'PECHS Branch'}) — ready for entry!`,
        'success'
      );
    }
  };

  const handleDeleteReceipt = (receiptId: string, grnLabel: string) => {
    const doDelete = () => {
      setLocalReceipts((prev) => {
        const updated = prev.filter((r) => r.id !== receiptId);
        if (!receiptsProp) {
          try {
            localStorage.setItem(STORAGE_KEY_RECEIPTS, JSON.stringify(updated));
          } catch (e) {
            console.error('Failed to update receipts in localStorage after delete', e);
          }
        }
        return updated;
      });

      if (onDeleteReceipt)
