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
import { normalizeBranchId } from '../types';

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

// Seed initial receipts using canonical General Registration Numbers (GR-1001..GR-1004)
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

// Presets for Branches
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

// 5 Colorful Houses Logo Component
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
  return `${d.padStart(2, '0')}-${months[mIdx]}-${y}`; }  export const ReceiptsBillingPortal: React.FC<ReceiptsBillingPortalProps> = ({ theme, activeBranch = 'johar', onShowToast, onRequestConfirm, availableTherapists = [], knownPatients = [], receipts: receiptsProp, clientProfiles = {}, users = {}, schedules = {}, announcements: announcementsProp, currentUser, onIssueReceipt, onDeleteReceipt, onResetParentPassword, onSaveAnnouncement, onDeleteAnnouncement, }) => { const isLight = theme === 'clinical-light' \vert{}\vert{} theme === 'warm-linen'; const isWarmLinen = theme === 'warm-linen'; const isObsidian = theme === 'obsidian';  // 1. Saved Receipts Database State (uses lifted App state when provided) const [localReceipts, setLocalReceipts] = useState<DualReceiptRecord[]>(() => { try { const stored = localStorage.getItem(STORAGE_KEY_RECEIPTS); if (stored) return migrateReceiptsToGrn(JSON.parse(stored)); } catch (e) { console.error(e); } return INITIAL_RECEIPTS_SEED; });  const receipts = receiptsProp ?? localReceipts;  // Next GRN sequence counter const [nextSeqNum, setNextSeqNum] = useState<number>(() => { try { const stored = localStorage.getItem(STORAGE_KEY_NEXT_NUM); if (stored) { const parsed = parseInt(stored, 10); if (!isNaN(parsed) && parsed >= 1005) return parsed; } } catch (e) { console.error(e); } return 1005; });  useEffect(() => { const computedNext = extractGrnNumber(generateNextGrn(receipts, clientProfiles, users, 1005)); if (computedNext && computedNext !== nextSeqNum) { setNextSeqNum(computedNext); } }, [receipts, clientProfiles, users]);  // Save receipts locally only when using internal fallback state useEffect(() => { if (receiptsProp) return; try { localStorage.setItem(STORAGE_KEY_RECEIPTS, JSON.stringify(localReceipts)); } catch (e) { console.error('Failed to save receipts to localStorage', e); } }, [localReceipts, receiptsProp]);  // Save next sequence number useEffect(() => { try { localStorage.setItem(STORAGE_KEY_NEXT_NUM, String(nextSeqNum)); } catch (e) { console.error(e); } }, [nextSeqNum]);  // Announcements fallback state when not lifted const [localAnnouncements, setLocalAnnouncements] = useState<ClinicAnnouncement[]>(() => { try { const stored = localStorage.getItem(STORAGE_KEY_LOCAL_ANNOUNCEMENTS); if (stored) return JSON.parse(stored); } catch (e) { console.error(e); } return []; }); const announcements = announcementsProp ?? localAnnouncements;  // Aggregated list of known patients from saved receipts and parent props const allKnownPatients = useMemo(() => { const set = new Set<string>(); receipts.forEach((r) => { if (r.studentName?.trim()) set.add(r.studentName.trim()); if (r.receivedFrom?.trim()) set.add(r.receivedFrom.trim()); }); (knownPatients \vert{}\vert{} []).forEach((p) => { if (p?.trim()) set.add(p.trim()); }); return Array.from(set).sort(); }, [receipts, knownPatients]);  const branchScopedReceipts = useMemo(() => { if (activeBranch === 'all') return receipts; return receipts.filter((r) => getReceiptBranchId(r) === activeBranch); }, [receipts, activeBranch]);  // 2. Active Form Receipt State (aligned with activeBranch on initial load) const [currentReceipt, setCurrentReceipt] = useState<DualReceiptRecord>(() => { if (activeBranch !== 'all') { const match = receipts.find((r) => getReceiptBranchId(r) === activeBranch); if (match) return match; const preset = activeBranch === 'johar' ? JOHAR_BRANCH_CONFIG : PECHS_BRANCH_CONFIG; return { ...(INITIAL_RECEIPTS_SEED[1] \vert{}\vert{} INITIAL_RECEIPTS_SEED[0]), ...preset }; } return receipts[0] \vert{}\vert{} INITIAL_RECEIPTS_SEED[0]; });  const prevActiveBranchRef = useRef<BranchId>(activeBranch); const studentManuallyEditedRef = useRef<boolean>(false);  // Synchronize receipt preview & branch preset whenever the top branch selector changes useEffect(() => { if (prevActiveBranchRef.current === activeBranch) return; prevActiveBranchRef.current = activeBranch; if (activeBranch === 'all') return;  const targetPreset = activeBranch === 'johar' ? JOHAR_BRANCH_CONFIG : PECHS_BRANCH_CONFIG; setCurrentReceipt((prev) => { const currentIsBlankDraft = !prev.receivedFrom?.trim() && !prev.studentName?.trim(); if (currentIsBlankDraft) { return { ...prev, ...targetPreset }; } if (getReceiptBranchId(prev) !== activeBranch) { const branchMatch = receipts.find((r) => getReceiptBranchId(r) === activeBranch); if (branchMatch) { studentManuallyEditedRef.current = false; setLastIssuedCreds(null); return branchMatch; } return { ...prev, ...targetPreset }; } return prev; }); }, [activeBranch, receipts]);  // 3. UI Navigation: Tab in Left Drawer ('form' \vert{} 'database' \vert{} 'parents') const [activeDrawerTab, setActiveDrawerTab] = useState<'form' \vert{} 'database' \vert{} 'parents'>('form');  // 4. Print / Preview Mode ('both' \vert{} 'client' \vert{} 'office') const [printViewMode, setPrintViewMode] = useState<ReceiptPrintMode>('both');  // 5. Search & Filter State const [searchQuery, setSearchQuery] = useState(''); const [selectedMonthFilter, setSelectedMonthFilter] = useState('ALL'); const [selectedPaymentModeFilter, setSelectedPaymentModeFilter] = useState('ALL'); const [parentSearchQuery, setParentSearchQuery] = useState('');  // 6. Parent Portal credentials & Notice composer states const [lastIssuedCreds, setLastIssuedCreds] = useState<{ grn: string; parentUser: UserAccount; isNewAccount: boolean; } \vert{} null>(null); const [showFormPassword, setShowFormPassword] = useState(false); const [revealedParentGrns, setRevealedParentGrns] = useState<Record<string, boolean>>({}); const [noticeForm, setNoticeForm] = useState<{ title: string; category: ClinicAnnouncement['category']; branch: BranchId; priority: ClinicAnnouncement['priority']; message: string; }>({ title: '', category: 'Center Notice', branch: activeBranch \vert{}\vert{} 'all', priority: 'normal', message: '', });  // 7. Action Loading states const [isExportingJpg, setIsExportingJpg] = useState(false); const [isPrinting, setIsPrinting] = useState(false);  const dualCopyContainerRef = useRef<HTMLDivElement>(null); const officeCopyCardRef = useRef<HTMLDivElement>(null); const clientCopyCardRef = useRef<HTMLDivElement>(null);  useEffect(() => { const handleAfterPrint = () => { setPrintViewMode('both'); }; window.addEventListener('afterprint', handleAfterPrint); return () => { window.removeEventListener('afterprint', handleAfterPrint); }; }, []);  const getTodayFormatted = () => { const today = new Date(); const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']; return `${String(today.getDate()).padStart(2, '0')}-${months[today.getMonth()]}-${today.getFullYear()}`;
  };

  const getBillingMonthFormatted = () => {
    const today = new Date();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    return `${monthNames[today.getMonth()]}${today.getFullYear()}`;
  };

  // 8. Auto GRN & New Receipt Generator
  const handleCreateNewReceipt = (options?: { skipSaveCurrent?: boolean }) => {
    if (!options?.skipSaveCurrent && currentReceipt.receivedFrom?.trim()) {
      handleSaveReceipt(false);
    }

    const config = activeBranch === 'johar' ? JOHAR_BRANCH_CONFIG : PECHS_BRANCH_CONFIG;
    const nextGrn = generateNextGrn(receipts, clientProfiles, users, nextSeqNum);
    const numVal = extractGrnNumber(nextGrn) || nextSeqNum;

    const newRecord: DualReceiptRecord = {
      id: `rcpt-${generateUUID()}`, grn: nextGrn, receiptNo: nextGrn, date: getTodayFormatted(), prefix: 'Master', receivedFrom: '', studentName: '', parentPhone: '', billingMonth: getBillingMonthFormatted(), amountPaid: 'Rs. 0/-', paymentMode: 'Cash', description: 'Therapy Fee (Monthly Sessions)', branchId: config.branchId, branchName: config.branchName, branchSubtitle: config.branchSubtitle, sessionTimetable: [ { id: `s-${generateUUID()}`,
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
      onShowToast(`Assigned new GRN ${nextGrn} (${config.branchId === 'johar' ? 'Johar Branch' : 'PECHS Branch'}) — ready for entry!`, 'success');
    }
  };

  const activeGrn = normalizeGrn(currentReceipt.grn || currentReceipt.receiptNo) || generateNextGrn(receipts, clientProfiles, users, 1005);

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

  // 9. Save / Update Receipt
  const handleSaveReceipt = (
    showNotification: boolean = true,
    receiptOverride?: DualReceiptRecord
  ): { receipt: DualReceiptRecord; parentUser: UserAccount } | null => {
    const target = receiptOverride || currentReceipt;
    const primaryName = (target.receivedFrom || target.studentName || '').trim();
    if (!primaryName) {
      if (showNotification && onShowToast) onShowToast('Please enter Client / Student Name before saving.', 'error');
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
              ? `Saved ${finalGrn} & auto-created Parent Portal login (${finalGrn} / ${result.parentUser.pass})!` : `Saved ${finalGrn} & updated Parent Portal schedule!`,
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
      title: `Parent Portal • ${finalGrn}`, staffKey: '', grn: finalGrn, studentName: canonicalReceipt.studentName \vert{}\vert{} canonicalReceipt.receivedFrom, guardianName: canonicalReceipt.receivedFrom, parentPhone: canonicalReceipt.parentPhone, branch: resolvedBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch', }; setLastIssuedCreds({ grn: finalGrn, parentUser: fallbackParent, isNewAccount: !activeParentUser });  if (showNotification && onShowToast) { onShowToast(`Receipt ${finalGrn} saved & Parent Portal credentials ready!`, 'success');
    }
    return { receipt: canonicalReceipt, parentUser: fallbackParent };
  };

  // 10. Fixed Delete Receipt Handler
  const handleDeleteReceipt = (receiptId: string, grnLabel: string) => {
    const doDelete = () => {
      // Remove from localReceipts if present (and update localStorage)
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

      // Notify parent handler if wired up (App.tsx / Firestore / lifted state)
      if (onDeleteReceipt) {
        onDeleteReceipt(receiptId);
      }

      // If the currently open receipt in form/preview was deleted, switch safely without re-saving it
      if (currentReceipt.id === receiptId) {
        const remaining = branchScopedReceipts.filter((r) => r.id !== receiptId);
        if (remaining.length > 0) {
          studentManuallyEditedRef.current = false;
          setCurrentReceipt(remaining[0]);
        } else {
          handleCreateNewReceipt({ skipSaveCurrent: true });
        }
      }

      if (onShowToast) {
        onShowToast(`Receipt ${grnLabel} deleted.`, 'info');
      }
    };

    if (onRequestConfirm) {
      onRequestConfirm(
        'Delete Receipt Record',
        `Are you sure you want to permanently delete Receipt ${grnLabel}?`, doDelete ); } else { doDelete(); } };  // 11. Duplicate Receipt for Same Client GRN const handleDuplicateAsNew = (r: DualReceiptRecord) => { const clientGrn = normalizeGrn(r.grn \vert{}\vert{} r.receiptNo) \vert{}\vert{} generateNextGrn(receipts, clientProfiles, users, nextSeqNum); const duplicated: DualReceiptRecord = { ...r, id: `rcpt-${generateUUID()}`,
      grn: clientGrn,
      receiptNo: clientGrn,
      date: getTodayFormatted(),
      billingMonth: getBillingMonthFormatted(),
      createdAt: new Date().toISOString(),
      updatedAt: undefined,
    };
    setCurrentReceipt(duplicated);
    setActiveDrawerTab('form');
    if (onShowToast) onShowToast(`Prepared new monthly receipt under ${clientGrn}!`, 'success');
  };

  // 12. Timetable Slot Modifications
  const handleAddSlot = () => {
    const newId = `s-${generateUUID()}`; setCurrentReceipt((prev) => ({ ...prev, sessionTimetable: [ ...prev.sessionTimetable, { id: newId, sessionType: 'Occupational Therapy (OT)', therapistName: availableTherapists[1]?.name \vert{}\vert{} 'Ms. Ayesha', scheduledDays: 'TUE & THU', timings: '11:00 AM - 11:45 AM', }, ], })); };  const handleUpdateSlot = (id: string, field: keyof ReceiptTimetableRow, val: string) => { setCurrentReceipt((prev) => ({ ...prev, sessionTimetable: prev.sessionTimetable.map((row) => row.id === id ? { ...row, [field]: val } : row ), })); };  const handleRemoveSlot = (id: string) => { if (currentReceipt.sessionTimetable.length <= 1) { if (onShowToast) onShowToast('Receipt must contain at least one session slot.', 'info'); return; } setCurrentReceipt((prev) => ({ ...prev, sessionTimetable: prev.sessionTimetable.filter((r) => r.id !== id), })); };  // 13. Switch branch preset (PECHS vs Johar) const handleApplyBranchPreset = (branch: 'pechs' \vert{} 'johar') => { const preset = branch === 'johar' ? JOHAR_BRANCH_CONFIG : PECHS_BRANCH_CONFIG; setCurrentReceipt((prev) => ({ ...prev, ...preset, })); if (onShowToast) onShowToast(`Applied ${branch === 'johar' ? 'Johar Main' : 'PECHS Campus'} bank and clinic presets!`, 'info');
  };

  // 14. Multi-Option Print Execution
  const handlePrint = (mode: ReceiptPrintMode, receiptOverride?: DualReceiptRecord) => {
    const baseRecord = receiptOverride || currentReceipt;
    if (receiptOverride) {
      studentManuallyEditedRef.current = false;
      setCurrentReceipt(receiptOverride);
    }
    const saved = baseRecord.receivedFrom?.trim() ? handleSaveReceipt(false, baseRecord) : null;
    const targetReceipt: DualReceiptRecord = saved?.receipt || {
      ...baseRecord,
      grn: normalizeGrn(baseRecord.grn || baseRecord.receiptNo) || activeGrn,
      receiptNo: normalizeGrn(baseRecord.grn || baseRecord.receiptNo) || activeGrn,
      amountPaid: formatAmountPaidDisplay(baseRecord.amountPaid),
    };

    setIsPrinting(true);
    setPrintViewMode(mode);

    if (onShowToast) {
      onShowToast(
        mode === 'both'
          ? 'Preparing 2-in-1 Dual Copy (A4 Portrait) print sheet...'
          : mode === 'client'
          ? 'Preparing Client Copy Only A4 print sheet...'
          : 'Preparing Office Copy Only A4 print sheet...',
        'info'
      );
    }

    const resetTimer = setTimeout(() => setIsPrinting(false), 3000);

    executeDualReceiptPrint(targetReceipt, {
      mode,
      onSuccess: (method) => {
        clearTimeout(resetTimer);
        setIsPrinting(false);
        if (onShowToast) {
          onShowToast(
            method === 'popout'
              ? 'Opened standalone A4 Print Preview window!'
              : 'Print dialog launched successfully!',
            'success'
          );
        }
      },
      onPopupBlocked: () => {
        clearTimeout(resetTimer);
        setIsPrinting(false);
        if (onShowToast) {
          onShowToast(
            'Pop-up print window was blocked by browser — downloaded printable Slip .HTML backup instead.',
            'info'
          );
        }
        downloadReceiptHtmlFile(targetReceipt, mode);
      },
      onError: (err) => {
        clearTimeout(resetTimer);
        setIsPrinting(false);
        console.warn('Native print error, offering HTML slip download:', err);
        if (onShowToast) onShowToast('Print unavailable in this frame — downloading standalone printable Slip .HTML...', 'info');
        downloadReceiptHtmlFile(targetReceipt, mode);
      },
    });
  };

  // 15. Save as JPG Image
  const handleSaveAsJpg = async (targetMode: ReceiptPrintMode) => {
    const saved = currentReceipt.receivedFrom?.trim() ? handleSaveReceipt(false) : null;
    const targetReceipt: DualReceiptRecord = saved?.receipt || {
      ...currentReceipt,
      grn: activeGrn,
      receiptNo: activeGrn,
      amountPaid: formatAmountPaidDisplay(currentReceipt.amountPaid),
    };

    setIsExportingJpg(true);
    setPrintViewMode(targetMode);

    await new Promise((resolve) => setTimeout(resolve, 120));

    try {
      let filename = `TherapyHub_Receipt_${activeGrn}`;
      if (targetMode === 'office') {
        filename += '_OfficeCopy';
      } else if (targetMode === 'client') {
        filename += '_ClientCopy';
      } else {
        filename += '_BothCopies_Dual';
      }

      if (onShowToast) onShowToast(`Rendering high-resolution JPG (${filename})...`, 'info');  try { await downloadReceiptRecordAsJpg(targetReceipt, targetMode, filename); } catch (offscreenErr) { console.warn('Offscreen JPG export fallback to live DOM capture:', offscreenErr); const targetElement = targetMode === 'office' ? officeCopyCardRef.current \vert{}\vert{} dualCopyContainerRef.current : targetMode === 'client' ? clientCopyCardRef.current \vert{}\vert{} dualCopyContainerRef.current : dualCopyContainerRef.current; if (!targetElement) { throw offscreenErr; } await downloadReceiptAsJpg(targetElement, filename); }  if (onShowToast) onShowToast(`Downloaded ${filename}.jpg successfully!`, 'success');
    } catch (e) {
      console.error('Failed to export JPG:', e);
      if (onShowToast) onShowToast('Failed to export JPG. Try Slip .HTML or Print instead.', 'error');
    } finally {
      setIsExportingJpg(false);
      setPrintViewMode('both');
    }
  };

  // 16. Export Branch-Filtered Receipts to Excel (.xlsx)
  const handleExportExcel = () => {
    try {
      const listToExport = branchScopedReceipts.length > 0 ? branchScopedReceipts : receipts;
      if (listToExport.length === 0) {
        if (onShowToast) onShowToast('No saved receipts to export yet.', 'info');
        return;
      }
      const branchSlug = activeBranch === 'all' ? 'AllCampuses' : activeBranch.toUpperCase();
      exportReceiptsToExcel(
        listToExport,
        `TherapyHub_GRN_Receipts_${branchSlug}_${new Date().toISOString().split('T')[0]}.xlsx`
      );
      if (onShowToast) {
        onShowToast(`Exported ${listToExport.length} GRN receipt${listToExport.length === 1 ? '' : 's'} to Excel (.xlsx)!`, 'success');
      }
    } catch (e) {
      console.error('Excel export failed:', e);
      if (onShowToast) onShowToast('Failed to export Excel file.', 'error');
    }
  };

  // 17. Filtered receipts list for database tab
  const filteredReceipts = useMemo(() => {
    return branchScopedReceipts.filter((r) => {
      const q = searchQuery.toLowerCase().trim();
      const grnStr = (r.grn || r.receiptNo || '').toLowerCase();
      const matchQuery =
        !q ||
        grnStr.includes(q) ||
        (r.receivedFrom || '').toLowerCase().includes(q) ||
        (r.studentName || '').toLowerCase().includes(q) ||
        (r.parentPhone || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.paymentMode || '').toLowerCase().includes(q);

      const matchMonth = selectedMonthFilter === 'ALL' || (r.billingMonth && r.billingMonth.includes(selectedMonthFilter));
      const matchMode = selectedPaymentModeFilter === 'ALL' || r.paymentMode === selectedPaymentModeFilter;

      return matchQuery && matchMonth && matchMode;
    });
  }, [branchScopedReceipts, searchQuery, selectedMonthFilter, selectedPaymentModeFilter]);

  // 18. Parent Portal Directory entries
  const parentDirectoryList = useMemo(() => {
    const parentUsers = (Object.values(users) as UserAccount[]).filter((u) => {
      if (u.role !== 'parent') return false;
      if (activeBranch !== 'all' && normalizeBranchId(u.branch) !== activeBranch) return false;
      return true;
    });
    const q = parentSearchQuery.trim().toLowerCase();
    return parentUsers
      .filter((u) => {
        if (!q) return true;
        return (
          (u.grn || u.username).toLowerCase().includes(q) ||
          (u.studentName || u.name || '').toLowerCase().includes(q) ||
          (u.guardianName || '').toLowerCase().includes(q) ||
          (u.parentPhone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.grn || a.username).localeCompare(b.grn || b.username));
  }, [users, parentSearchQuery, activeBranch]);

  const handlePublishAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeForm.title.trim() || !noticeForm.message.trim()) {
      if (onShowToast) onShowToast('Please enter notice title and message.', 'error');
      return;
    }
    const newAnn: ClinicAnnouncement = {
      id: `ann-${generateUUID()}`,
      title: noticeForm.title.trim(),
      message: noticeForm.message.trim(),
      category: noticeForm.category,
      branch: noticeForm.branch,
      priority: noticeForm.priority,
      createdAt: new Date().toISOString(),
      createdBy: currentUser?.name || 'Clinic Admin',
      isActive: true,
    };
    if (onSaveAnnouncement) {
      onSaveAnnouncement(newAnn);
    } else {
      const updated = [newAnn, ...localAnnouncements];
      setLocalAnnouncements(updated);
      localStorage.setItem(STORAGE_KEY_LOCAL_ANNOUNCEMENTS, JSON.stringify(updated));
    }
    setNoticeForm({
      title: '',
      category: 'Center Notice',
      branch: activeBranch || 'all',
      priority: 'normal',
      message: '',
    });
    if (onShowToast) onShowToast('Announcement published live to Parent Portals!', 'success');
  };

  const effectiveReceiptsForTotals = useMemo(() => {
    const base = [...branchScopedReceipts];
    const currentInBranch = activeBranch === 'all' || getReceiptBranchId(currentReceipt) === activeBranch;
    if (!currentInBranch) return base;

    const existingIdx = base.findIndex((r) => r.id === currentReceipt.id);
    if (existingIdx >= 0) {
      base[existingIdx] = currentReceipt;
      return base;
    }

    const hasDraftContent =
      Boolean(currentReceipt.receivedFrom?.trim()) ||
      Boolean(currentReceipt.studentName?.trim()) ||
      parseAmountNumeric(currentReceipt.amountPaid) > 0;
    if (hasDraftContent) {
      return [currentReceipt, ...base];
    }
    return base;
  }, [branchScopedReceipts, currentReceipt, activeBranch]);

  const totalAmountSum = useMemo(() => {
    return effectiveReceiptsForTotals.reduce((acc, r) => acc + parseAmountNumeric(r.amountPaid), 0);
  }, [effectiveReceiptsForTotals]);

  const SingleReceiptCard = ({
    copyType,
    cardRef,
    isExpanded = false,
  }: {
    copyType: 'OFFICE COPY' | 'CLIENT COPY';
    cardRef?: React.RefObject<HTMLDivElement | null>;
    isExpanded?: boolean;
  }) => {
    const receivedFromDisplay = `${currentReceipt.prefix ? `${currentReceipt.prefix} ` : ''}${
      currentReceipt.receivedFrom || '________________________'
    }`;
    const studentNameClean = (currentReceipt.studentName || '').trim();
    const receivedFromClean = (currentReceipt.receivedFrom || '').trim();
    const showDistinctStudent =
      studentNameClean &&
      receivedFromClean &&
      studentNameClean.toLowerCase() !== receivedFromClean.toLowerCase();

    return (
      <div
        ref={cardRef as any}
        className={`receipt-card w-full bg-white text-black rounded-xl select-text transition-all ${
          isExpanded
            ? 'single-mode-card p-4 sm:p-8 min-h-[680px] flex flex-col justify-between shadow-md'
            : 'p-3 sm:p-4 min-h-[360px] flex flex-col justify-between shadow-xs'
        }`}
        style={{ border: '1.5px solid #000000' }}
      >
        <div className="flex flex-col items-center text-center">
          <div className="w-full flex flex-col sm:grid sm:grid-cols-[1fr_auto_1fr] items-center sm:items-start gap-1.5">
            <div className="hidden sm:block" />
            <div className="order-2 sm:order-none flex justify-center">
              <div
                className={`bg-[#003884] text-white rounded-xl flex flex-col items-center justify-center shadow-xs ${
                  isExpanded ? 'px-6 sm:px-8 py-2' : 'px-4 sm:px-6 py-1'
                }`}
              >
                <TherapyHubHousesLogo />
                <span
                  className={`text-[#facc15] font-black tracking-wide uppercase mt-0.5 whitespace-nowrap ${
                    isExpanded ? 'text-[10px] sm:text-xs' : 'text-[8.5px] sm:text-[10px]'
                  }`}
                >
                  All Therapies Under One Roof
                </span>
              </div>
            </div>
            <div className="order-1 sm:order-none w-full sm:w-auto flex justify-end">
              <span
                className={`bg-black text-white font-black tracking-wider rounded-xs uppercase inline-block shadow-xs whitespace-nowrap ${
                  isExpanded ? 'text-[11px] sm:text-xs px-3 py-1' : 'text-[9.5px] sm:text-[11px] px-2.5 py-0.5'
                }`}
              >
                {copyType}
              </span>
            </div>
          </div>

          <h2
            className={`text-[#157347] font-black tracking-wider uppercase font-serif ${
              isExpanded ? 'text-2xl sm:text-4xl mt-2' : 'text-xl sm:text-2xl mt-1'
            }`}
          >
            {currentReceipt.branchName || 'THERAPY HUB'}
          </h2>

          <p
            className={`font-bold text-black max-w-xl break-words ${
              isExpanded ? 'text-xs sm:text-sm mt-1' : 'text-[10px] sm:text-[11px] mt-0.5'
            }`}
          >
            {currentReceipt.branchSubtitle}
          </p>
        </div>

        <div
          className={`info-box meta-box rounded-xl bg-white font-semibold ${ isExpanded ? 'p-3.5 mt-4 text-sm' : 'p-2.5 mt-2.5 text-xs' }`} style={{ border: '1.5px solid #000000' }} > <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1"> <div className="space-y-1 min-w-0"> <div className="flex items-baseline gap-1.5 min-w-0"> <span className="font-black text-black tracking-wide shrink-0">GENERAL REG. NO (GRN):</span> <span className="font-black text-[#0070c0] font-mono break-all">{activeGrn}</span> </div> <div className="flex items-baseline gap-1.5 min-w-0"> <span className="font-black text-black tracking-wide shrink-0">RECEIVED FROM:</span> <span className="font-bold text-black break-words min-w-0"> {receivedFromDisplay} {showDistinctStudent ? ` (${studentNameClean})` : ''}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">PAYMENT MODE:</span>
                <span className="font-bold text-black break-words min-w-0">{currentReceipt.paymentMode}</span>
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">DATE:</span>
                <span className="font-bold text-black break-words min-w-0">{currentReceipt.date || '—'}</span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">AMOUNT PAID:</span>
                <span className="font-black text-black break-words min-w-0">{currentReceipt.amountPaid || 'Rs. 0/-'}</span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">DESCRIPTION:</span>
                <span className="font-bold text-black break-words min-w-0">{currentReceipt.description || '—'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className={isExpanded ? 'mt-4' : 'mt-2.5'}>
          <div
            className={`font-black uppercase tracking-wider text-black mb-1 ${
              isExpanded ? 'text-xs' : 'text-[10px]'
            }`}
          >
            SESSION TIMETABLE
          </div>
          <div className="rounded-sm overflow-x-auto" style={{ border: '1.5px solid #000000' }}>
            <table className="timetable receipt-table w-full text-left border-collapse min-w-[440px]">
              <thead>
                <tr className="bg-black text-white font-black">
                  <th
                    className={`uppercase tracking-wider ${
                      isExpanded ? 'p-2 text-xs w-[32%]' : 'p-1 text-[9px] w-[32%]'
                    }`}
                    style={{ border: '1.5px solid #000000' }}
                  >
                    SESSION TYPE
                  </th>
                  <th
                    className={`uppercase tracking-wider ${
                      isExpanded ? 'p-2 text-xs w-[26%]' : 'p-1 text-[9px] w-[26%]'
                    }`}
                    style={{ border: '1.5px solid #000000' }}
                  >
                    THERAPIST NAME
                  </th>
                  <th
                    className={`uppercase tracking-wider ${
                      isExpanded ? 'p-2 text-xs w-[20%]' : 'p-1 text-[9px] w-[20%]'
                    }`}
                    style={{ border: '1.5px solid #000000' }}
                  >
                    SCHEDULED DAYS
                  </th>
                  <th
                    className={`uppercase tracking-wider ${
                      isExpanded ? 'p-2 text-xs w-[22%]' : 'p-1 text-[9px] w-[22%]'
                    }`}
                    style={{ border: '1.5px solid #000000' }}
                  >
                    TIMINGS
                  </th>
                </tr>
              </thead>
              <tbody className="font-bold text-black">
                {(currentReceipt.sessionTimetable || []).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td
                      className={`break-words ${isExpanded ? 'p-2 text-xs' : 'p-1 text-[9.5px]'}`} style={{ border: '1.5px solid #000000' }} > {row.sessionType} </td> <td className={`break-words ${isExpanded ? 'p-2 text-xs' : 'p-1 text-[9.5px]'}`}
                      style={{ border: '1.5px solid #000000' }}
                    >
                      {row.therapistName}
                    </td>
                    <td
                      className={`uppercase break-words ${isExpanded ? 'p-2 text-xs' : 'p-1 text-[9.5px]'}`}
                      style={{ border: '1.5px solid #000000' }}
                    >
                      {row.scheduledDays}
                    </td>
                    <td
                      className={`font-mono break-words ${isExpanded ? 'p-2 text-xs' : 'p-1 text-[9.5px]'}`}
                      style={{ border: '1.5px solid #000000' }}
                    >
                      {row.timings}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div
          className={`info-box bank-box rounded-xl bg-white font-semibold ${
            isExpanded ? 'p-3.5 mt-4 text-sm' : 'p-2 mt-2.5 text-xs'
          }`}
          style={{ border: '1.5px solid #000000' }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1">
            <div className="space-y-1 min-w-0">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">BANK NAME:</span>
                <span className="font-bold text-black break-words min-w-0">{currentReceipt.bankName}</span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">ACCOUNT NO:</span>
                <span className="font-bold text-black font-mono break-all min-w-0">{currentReceipt.accountNo}</span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">CONTACT NO:</span>
                <span className="font-bold text-black break-words min-w-0">{currentReceipt.contactNo}</span>
              </div>
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">ACC TITLE:</span>
                <span className="font-bold text-black break-words min-w-0">{currentReceipt.accTitle}</span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-black text-black tracking-wide shrink-0">IBAN:</span>
                <span className="font-bold text-black font-mono text-[10px] sm:text-xs break-all min-w-0">
                  {currentReceipt.iban}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className={`flex flex-wrap items-center justify-between gap-2 mt-2.5 ${isExpanded ? 'pt-4' : 'pt-1'}`}>
          <div
            className={`stamp-box rounded-lg font-black uppercase tracking-wider inline-flex items-center justify-center text-slate-800 ${
              isExpanded ? 'px-6 py-2.5 text-xs' : 'px-3 py-1.5 text-[9px]'
            }`}
            style={{ border: '1.5px dashed #000000' }}
          >
            {currentReceipt.stampText || 'OFFICIAL STAMP'}
          </div>
          <div className={`font-bold text-black ${isExpanded ? 'text-sm' : 'text-xs'}`}>
            {currentReceipt.signatureTitle || 'Authorized Signature: __________________'}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div
        className={`p-4 sm:p-5 rounded-3xl border shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 no-print transition-all ${
          isWarmLinen
            ? 'bg-[#f4f1ea] border-[#e2ddd1] text-stone-900'
            : isLight
            ? 'bg-white border-slate-200 text-slate-800'
            : isObsidian
            ? 'bg-neutral-900/90 border-neutral-800 text-white'
            : 'bg-slate-900/80 border-slate-800 text-white'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className={`p-3 rounded-2xl border flex items-center justify-center shrink-0 shadow-xs ${isLight ? 'bg-amber-50 border-amber-200 text-amber-600' : 'bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border-amber-500/40 text-amber-300'}`}> <FileText className={`w-6 h-6 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                Official Receipts & Billing Center
              </h2>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${isLight ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'}`}>
                2-in-1 Dual A4 + JPG
              </span>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                activeBranch === 'johar'
                  ? isLight ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : activeBranch === 'pechs'
                  ? isLight ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                  : isLight ? 'bg-slate-100 text-slate-700 border-slate-300' : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}>
                {activeBranch === 'johar' ? 'Johar Branch' : activeBranch === 'pechs' ? 'PECHS Branch' : 'All Campuses'}
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Client & Office copy receipts generator with auto-sequencing, timetable scheduling & Excel export
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-stretch md:self-auto justify-start md:justify-end tabular-nums">
          <div
            className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/30 border-slate-800'
            }`}
          >
            <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Issued:</span>
            <span className={`font-mono font-bold ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>{effectiveReceiptsForTotals.length}</span>
          </div>

          <div
            className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/30 border-slate-800'
            }`}
          >
            <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Billed:</span>
            <span className={`font-mono font-black ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
              Rs. {totalAmountSum.toLocaleString()}/-
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleCreateNewReceipt()}
            className="px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md cursor-pointer transition-all shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Receipt</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`lg:col-span-5 min-w-0 rounded-3xl border shadow-sm p-4 sm:p-5 no-print space-y-4 ${
            isWarmLinen
              ? 'bg-[#fcfbf7] border-[#e2ddd1]'
              : isLight
              ? 'bg-white border-slate-200'
              : isObsidian
              ? 'bg-neutral-900 border-neutral-800'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className={`flex flex-wrap sm:flex-nowrap items-center p-1 rounded-2xl border gap-1 ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/15 border-slate-700/50'}`}>
            <button
              type="button"
              onClick={() => setActiveDrawerTab('form')}
              className={`flex-1 min-w-[90px] py-2 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                activeDrawerTab === 'form'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-xs'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Edit className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Receipt Entry</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawerTab('database')}
              className={`flex-1 min-w-[90px] py-2 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                activeDrawerTab === 'database'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-xs'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Registry ({branchScopedReceipts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDrawerTab('parents')}
              className={`flex-1 min-w-[100px] py-2 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                activeDrawerTab === 'parents'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Parents & Notices</span>
            </button>
          </div>

          {activeDrawerTab === 'form' ? (
            <div className="space-y-4">
              <div
                className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <span className={`text-[10px] font-bold uppercase block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Active Client GRN (General Reg. No)
                  </span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <input
                      type="text"
                      value={currentReceipt.grn || currentReceipt.receiptNo}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setCurrentReceipt((prev) => ({ ...prev, grn: val, receiptNo: val }));
                      }}
                      className={`w-28 px-2 py-0.5 rounded-lg border text-sm font-black font-mono text-[#0070c0] focus:outline-none ${
                        isLight ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'
                      }`}
                    />
                    <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${isLight ? 'bg-cyan-100 text-cyan-800' : 'bg-cyan-500/20 text-cyan-400'}`}>
                      Primary GRN ID
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleApplyBranchPreset('pechs')}
                    className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition-colors cursor-pointer ${
                      currentReceipt.branchSubtitle.includes('P.E.C.H.S')
                        ? 'bg-cyan-600 text-white border-cyan-500'
                        : isLight
                        ? 'text-slate-600 hover:bg-slate-
