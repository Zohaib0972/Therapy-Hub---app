import React, { useState, useEffect, useMemo } from 'react';
import {
  Menu,
  Printer,
  Files,
  Download,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  KeyRound,
  Stethoscope,
  Building2,
  Calendar,
  Clock,
  Users,
  Sun,
  Moon,
  Leaf,
  Palette,
  MapPin,
  Gem,
  Compass,
  UserCog,
  Radio,
  Wifi,
  WifiOff,
  Database,
  MessageSquare,
  UploadCloud,
  Settings,
  BarChart3,
  TrendingUp,
  Layers,
  ArrowUpRight,
  Star,
  Building,
  Wallet,
  Lock,
  FileText,
  LogOut,
  ChevronRight,
  CalendarDays,
  RefreshCw,
  CloudOff,
} from 'lucide-react';
import {
  UserAccount,
  UserPermissions,
  ScheduleMap,
  TherapistSchedule,
  ScheduleSlot,
  DayKey,
  PortalTheme,
  ActivePortalTab,
  PatientAttendanceRecord,
  AuditLogEntry,
  WaitlistEntry,
  BranchId,
  DualReceiptRecord,
  ClientProfile,
  ClinicAnnouncement,
  CLINIC_BRANCHES,
  normalizeBranchId,
  getBranchDisplayName,
  isZohaibAdmin,
} from './types';
import { INITIAL_USERS, INITIAL_SCHEDULE_DATA } from './data/initialData';
import {
  loadFromStorage,
  saveToStorage,
  STORAGE_KEY_SCHEDULES,
  STORAGE_KEY_USERS,
  STORAGE_KEY_SESSION,
  STORAGE_KEY_WAITLIST,
  DEFAULT_WAITLIST,
  getScheduleStats,
  exportScheduleToCsv,
  exportAllSchedulesToCsv,
  calculateNextSlotTime,
  getLastSlotTiming,
  sanitizeSchedules,
  sanitizeUsers,
  createDefaultTherapistSchedule,
  isTherapistUser,
  isParentScheduleEntry,
  purgeParentSchedules,
  reconcileTherapistSchedules,
} from './utils/scheduleUtils';
import {
  OFFLINE_COLLECTION_KEYS,
  generateUUID,
  getPendingRecordIdsSnapshot,
  loadOfflineCollection,
  mergePatientAttendanceRecords,
  mergeSchedulesPreservingPending,
  onSyncQueueChanged,
  saveOfflineCollection,
} from './utils/offlineStorage';
import {
  SyncStatus,
  flushPendingSyncQueue,
  initRealtimeSync,
  isOnlineNow,
  onRealtimeStatusChange,
  onSyncFlushCompleted,
  pushSchedulesToServer,
  pushUsersToServer,
  pushWaitlistToServer,
  pushReceiptsToServer,
  pushClientProfilesToServer,
  pushAnnouncementsToServer,
  syncPatientAttendanceMutation,
  syncSlotScheduleMutation,
  fetchServerClinicData,
} from './utils/realtimeSync';
import { deleteScheduleFromFirestore, deleteUserFromFirestore } from './firebase';
import {
  STORAGE_KEY_RECEIPTS,
  STORAGE_KEY_CLIENT_PROFILES,
  STORAGE_KEY_ANNOUNCEMENTS,
  normalizeGrn,
  generateNextGrn,
  findExistingGrnForClient,
  migrateReceiptsToGrn,
  generateSecureParentPassword,
  buildClientLiveSchedule,
} from './utils/grnUtils';
import { BranchGatewayScreen } from './components/BranchGatewayScreen';
import { LoginScreen } from './components/LoginScreen';
import { ParentPortalView } from './components/ParentPortalView';
import { MiniErpPortal } from './components/MiniErpPortal';
import { Sidebar } from './components/Sidebar';
import { ScheduleTable } from './components/ScheduleTable';
import { ScheduleAnalyticsDashboard } from './components/ScheduleAnalyticsDashboard';
import { AttendancePortal } from './components/AttendancePortal';
import { PatientAttendancePortal } from './components/PatientAttendancePortal';
import { WaitlistPortal } from './components/WaitlistPortal';
import { LiveMessagesPortal } from './components/LiveMessagesPortal';
import { DocumentsHubPortal } from './components/DocumentsHubPortal';
import { AddTherapistModal } from './components/AddTherapistModal';
import { AddSlotModal } from './components/AddSlotModal';
import { PrintAllStaffView } from './components/PrintAllStaffView';
import { ManageUsersModal } from './components/ManageUsersModal';
import { EditProfileModal } from './components/EditProfileModal';
import { ConfirmDialog, ConfirmDialogState } from './components/ConfirmDialog';
import { ClinicalPrintModal } from './components/ClinicalPrintModal';
import { DualReceiptModal } from './components/DualReceiptModal';
import { ReceiptsBillingPortal } from './components/ReceiptsBillingPortal';
import { MobileBottomNav } from './components/MobileBottomNav';

const DEFAULT_RECEIPTS_SEED: DualReceiptRecord[] = [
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
      { id: 's-1', sessionType: 'Speech Therapy (ST)', therapistName: 'Ms. Sana', scheduledDays: 'MON & FRI', timings: '11:00 AM - 11:45 AM' },
      { id: 's-2', sessionType: 'Occupational Therapy (OT)', therapistName: 'Ms. Ayesha', scheduledDays: 'MON', timings: '11:45 AM - 12:30 PM' },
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
      { id: 's-1', sessionType: 'Occupational Therapy (OT)', therapistName: 'Ms. Shawana', scheduledDays: 'MON & WED', timings: '10:00 AM - 10:45 AM' },
      { id: 's-2', sessionType: 'Sensory Integration Therapy', therapistName: 'Ms. Hiba', scheduledDays: 'SAT', timings: '11:00 AM - 11:45 AM' },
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
      { id: 's-1', sessionType: 'Speech Therapy (ST)', therapistName: 'Ms. Sana', scheduledDays: 'TUE & THU', timings: '12:00 PM - 12:45 PM' },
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
      { id: 's-1', sessionType: 'Behavioral Therapy (BT)', therapistName: 'Ms. Alizeh', scheduledDays: 'MON, WED & FRI', timings: '01:00 PM - 01:45 PM' },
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

const buildProfilesFromReceipts = (list: DualReceiptRecord[]): Record<string, ClientProfile> => {
  const map: Record<string, ClientProfile> = {};
  list.forEach((r) => {
    const grn = normalizeGrn(r.grn || r.receiptNo);
    if (!grn) return;
    const branch: 'johar' | 'pechs' = r.branchId || (r.branchSubtitle?.toLowerCase().includes('johar') ? 'johar' : 'pechs');
    map[grn] = {
      grn,
      studentName: r.studentName || r.receivedFrom,
      guardianName: r.receivedFrom,
      prefix: r.prefix,
      phone: r.parentPhone || '',
      branch,
      branchName: branch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch',
      sessionTimetable: r.sessionTimetable || [],
      latestReceiptId: r.id,
      latestBillingMonth: r.billingMonth,
      createdAt: r.createdAt || new Date().toISOString(),
      updatedAt: r.updatedAt || r.createdAt || new Date().toISOString(),
    };
  });
  return map;
};

const DEFAULT_ANNOUNCEMENTS_SEED: ClinicAnnouncement[] = [
  {
    id: 'ann-seed-1',
    title: '24/7 Parent Portal Live Schedule & Receipts Access',
    message:
      'Parents can now log in anytime using their General Registration Number (GRN) and Password to check live therapy timings, therapist leave/off notices, and download official fee receipts.',
    category: 'Center Notice',
    branch: 'all',
    priority: 'normal',
    createdAt: '2026-09-24T09:00:00Z',
    createdBy: 'Zohaib Anwar',
    isActive: true,
  },
  {
    id: 'ann-seed-2',
    title: 'Saturday Morning Sensory Integration Assessment Clinic',
    message:
      'Regular speech, OT, and sensory integration therapy sessions will run on schedule this Saturday (10:00 AM - 02:00 PM) at both Johar & PECHS campuses.',
    category: 'Timing Change',
    branch: 'all',
    priority: 'normal',
    createdAt: '2026-09-22T12:00:00Z',
    createdBy: 'Clinical Administration',
    isActive: true,
  },
];

export default function App() {
  // 1. Core State
  const STORAGE_KEY_DELETED_USERS = 'therapy_hub_deleted_users_v1';
  const STORAGE_KEY_DELETED_THERAPISTS = 'therapy_hub_deleted_therapists_v1';
  const [deletedUsernames, setDeletedUsernames] = useState<string[]>(() =>
    loadFromStorage<string[]>(STORAGE_KEY_DELETED_USERS, [])
  );
  const [deletedTherapistKeys, setDeletedTherapistKeys] = useState<string[]>(() =>
    loadFromStorage<string[]>(STORAGE_KEY_DELETED_THERAPISTS, [])
  );

  const [users, setUsers] = useState<Record<string, UserAccount>>(() => {
    const stored = loadFromStorage<Record<string, UserAccount>>(STORAGE_KEY_USERS, INITIAL_USERS);
    const deleted = loadFromStorage<string[]>(STORAGE_KEY_DELETED_USERS, []);
    const deletedSet = new Set(deleted.map((d) => d.toLowerCase().trim()));

    const merged: Record<string, UserAccount> = {};
    const rawAll = { ...INITIAL_USERS, ...stored };
    for (const [k, u] of Object.entries(rawAll)) {
      if (!deletedSet.has(k.toLowerCase().trim())) {
        merged[k] = u && u.role === 'parent' ? { ...u, category: 'parent', staffKey: '' } : u;
      }
    }

    // Always guarantee Lead Admin Zohaib exists
    merged.zohaib = {
      ...(INITIAL_USERS.zohaib || {}),
      ...(stored?.zohaib || {}),
      username: 'zohaib',
      name: 'Zohaib Anwar',
      pass: 'admin123',
      role: 'admin',
      title: 'Clinical Director & Lead Admin',
      staffKey: 'ALL',
      avatarInitials: 'ZA',
      dept: 'Executive Management',
      branch: 'Johar Branch (Main Branch)',
      shiftStart: '09:00',
      shiftEnd: '17:00',
    };

    // Seed default Parent Portal accounts for GR-1001..GR-1004 if not yet present
    DEFAULT_RECEIPTS_SEED.forEach((seedR) => {
      const g = normalizeGrn(seedR.grn);
      const uKey = g.toLowerCase();
      if (!merged[uKey] && !deletedSet.has(uKey)) {
        const suffix = g.replace('GR-', '');
        merged[uKey] = {
          username: uKey,
          name: `${seedR.studentName || seedR.receivedFrom} (Parent)`,
          pass: `TH@${suffix}`,
          role: 'parent',
          category: 'parent',
          title: `Parent Portal • ${g}`,
          staffKey: '',
          avatarInitials: (seedR.studentName || seedR.receivedFrom || 'P').charAt(0).toUpperCase(),
          branch: seedR.branchId === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch',
          grn: g,
          studentName: seedR.studentName || seedR.receivedFrom,
          guardianName: seedR.receivedFrom,
          parentPhone: seedR.parentPhone,
        };
      }
    });

    return merged;
  });

  const staleParentScheduleKeysRef = React.useRef<string[]>([]);

  const [schedules, setSchedules] = useState<ScheduleMap>(() => {
    const raw = loadFromStorage<Record<string, any>>(STORAGE_KEY_SCHEDULES, INITIAL_SCHEDULE_DATA);
    const cleaned = sanitizeSchedules(raw);
    const deleted = loadFromStorage<string[]>(STORAGE_KEY_DELETED_THERAPISTS, []);
    const deletedSet = new Set(deleted.map((d) => d.toLowerCase().trim()));
    const safe: ScheduleMap = {};
    for (const [k, s] of Object.entries(cleaned || {})) {
      if (!deletedSet.has(k.toLowerCase().trim())) {
        safe[k] = s;
      }
    }
    const base = Object.keys(safe).length > 0 ? safe : (cleaned || INITIAL_SCHEDULE_DATA);
    const storedUsers = loadFromStorage<Record<string, UserAccount>>(STORAGE_KEY_USERS, INITIAL_USERS);
    const allKnownUsers = { ...INITIAL_USERS, ...(storedUsers || {}) };

    // Track any bogus parent keys in raw storage so we delete them from Firestore too
    const rawEntries = raw && typeof raw === 'object' ? Object.entries(raw) : [];
    const staleKeys: string[] = [];
    for (const [rk, rv] of rawEntries) {
      if (rv && typeof rv === 'object' && isParentScheduleEntry(rk, rv as any, allKnownUsers)) {
        staleKeys.push(rk);
      }
    }

    const { mergedSchedules, removedKeys } = reconcileTherapistSchedules(
      base,
      allKnownUsers,
      INITIAL_SCHEDULE_DATA,
      deleted
    );
    staleParentScheduleKeysRef.current = Array.from(new Set([...staleKeys, ...removedKeys]));
    return mergedSchedules;
  });

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    const raw = loadFromStorage<UserAccount | null>(STORAGE_KEY_SESSION, null);
    if (!raw || typeof raw !== 'object') return null;
    const safeName = raw.name || raw.username || 'User';
    return {
      ...raw,
      name: safeName,
      avatarInitials:
        raw.avatarInitials ||
        (safeName.trim() ? safeName.trim().charAt(0).toUpperCase() : 'U'),
    };
  });

  // 6 Themes: executive, clinical-light, emerald, sapphire, amethyst, nordic
  const [theme, setTheme] = useState<PortalTheme>(() =>
    loadFromStorage<PortalTheme>('therapy_hub_theme_v1', 'executive')
  );

  // Active Portal Tab: 'schedules' or 'attendance'
  const [activePortalTab, setActivePortalTab] = useState<ActivePortalTab>('schedules');

  const STORAGE_KEY_PATIENT_ATTENDANCE = 'therapy_hub_patient_attendance_v1';
  const [patientAttendanceRecords, setPatientAttendanceRecords] = useState<Record<string, PatientAttendanceRecord>>(() =>
    loadFromStorage<Record<string, PatientAttendanceRecord>>(STORAGE_KEY_PATIENT_ATTENDANCE, {})
  );

  const handleUpdatePatientAttendanceRecords = (
    nextRecords: Record<string, PatientAttendanceRecord>,
    auditEntry?: AuditLogEntry,
    changedRecords?: PatientAttendanceRecord[]
  ) => {
    setPatientAttendanceRecords(nextRecords);
    saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, nextRecords);
    saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, nextRecords).catch(() => {});

    const changedList =
      changedRecords && changedRecords.length > 0
        ? changedRecords
        : (Object.values(nextRecords) as PatientAttendanceRecord[]).filter((r) => r.syncStatus === 'pending');

    if (changedList.length > 0) {
      syncPatientAttendanceMutation({
        changedRecords: changedList,
        allRecords: nextRecords,
        auditEntry,
        modifiedBy: currentUser?.name,
      }).then((res) => {
        if (res.synced) {
          setPatientAttendanceRecords(res.records);
          saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, res.records);
        }
      });
    }
  };

  // Waitlist State
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>(() =>
    loadFromStorage<WaitlistEntry[]>(STORAGE_KEY_WAITLIST, DEFAULT_WAITLIST)
  );

  const handleUpdateWaitlist = (
    nextWaitlist: WaitlistEntry[],
    auditEntry?: AuditLogEntry,
    toastMsg?: string
  ) => {
    setWaitlist(nextWaitlist);
    saveToStorage(STORAGE_KEY_WAITLIST, nextWaitlist);
    pushWaitlistToServer(nextWaitlist, auditEntry, currentUser?.name);
    if (toastMsg) triggerToast(toastMsg);
  };

  // Receipts, GRN Client Profiles & Center Announcements State
  const [receipts, setReceipts] = useState<DualReceiptRecord[]>(() => {
    const raw = loadFromStorage<DualReceiptRecord[]>(STORAGE_KEY_RECEIPTS, DEFAULT_RECEIPTS_SEED);
    return migrateReceiptsToGrn(raw && raw.length > 0 ? raw : DEFAULT_RECEIPTS_SEED);
  });

  const [clientProfiles, setClientProfiles] = useState<Record<string, ClientProfile>>(() => {
    const stored = loadFromStorage<Record<string, ClientProfile>>(STORAGE_KEY_CLIENT_PROFILES, {});
    const seeded = buildProfilesFromReceipts(DEFAULT_RECEIPTS_SEED);
    return { ...seeded, ...(stored || {}) };
  });

  const [announcements, setAnnouncements] = useState<ClinicAnnouncement[]>(() =>
    loadFromStorage<ClinicAnnouncement[]>(STORAGE_KEY_ANNOUNCEMENTS, DEFAULT_ANNOUNCEMENTS_SEED)
  );

  const [activeBranch, setActiveBranch] = useState<BranchId>(() =>
    loadFromStorage<BranchId>('therapy_hub_active_branch_v1', 'johar')
  );
  // Branch selected on initial Gateway screen before login
  const [gatewayBranch, setGatewayBranch] = useState<'johar' | 'pechs' | null>(null);
  const [loginMode, setLoginMode] = useState<'staff' | 'parent'>('staff');
  const [selectedKey, setSelectedKey] = useState<string>('MS SHAWANA');
  const [hideEmptyCells, setHideEmptyCells] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleSelectBranch = (b: BranchId) => {
    // Only Lead Admin Zohaib can switch branches or view both branches!
    if (!isZohaibAdmin(currentUser)) {
      const lockedBranch = normalizeBranchId(currentUser?.branch);
      setActiveBranch(lockedBranch);
      triggerToast(`Branch access locked to your assigned facility: ${getBranchDisplayName(lockedBranch)}`);
      return;
    }

    setActiveBranch(b);
    saveToStorage('therapy_hub_active_branch_v1', b);

    if (b === 'johar') {
      triggerToast('Switched to Johar Branch (Main Branch & Head Office)');
    } else if (b === 'pechs') {
      triggerToast('Switched to PECHS Branch Campus');
    } else {
      triggerToast('Switched to Consolidated Both Branches View (Lead Admin Zohaib)');
    }

    if (b !== 'all') {
      const list = Object.values(schedules) as TherapistSchedule[];
      const branchTherapists = list.filter((t) => normalizeBranchId(t.branch) === b);
      if (branchTherapists.length > 0) {
        const isCurrentInBranch = branchTherapists.some((t) => t.key === selectedKey);
        if (!isCurrentInBranch) {
          setSelectedKey(branchTherapists[0].key);
        }
      }
    }
  };

  // Strict Branch Isolation: specialists for PECHS only show PECHS; Johar only shows Johar (never Parent accounts)
  const branchFilteredTherapists = useMemo(() => {
    const list = (Object.values(schedules) as TherapistSchedule[]).filter(
      (t): t is TherapistSchedule =>
        Boolean(t && (t as any).key && (t as any).title && !isParentScheduleEntry(t.key, t, users))
    );
    if (activeBranch === 'all') return list;

    // Strict filter: only specialists whose branch exactly matches activeBranch
    const branchList = list.filter((t) => normalizeBranchId(t.branch) === activeBranch);
    return branchList;
  }, [schedules, activeBranch, users]);

  // Strict Branch Isolation for Schedules Map (Patient Attendance, Waitlist, etc.)
  const branchFilteredSchedules = useMemo<Record<string, TherapistSchedule>>(() => {
    const filtered: Record<string, TherapistSchedule> = {};
    const entries = Object.entries(schedules) as [string, TherapistSchedule][];
    for (const [k, v] of entries) {
      if (!v || isParentScheduleEntry(k, v, users)) continue;
      if (activeBranch === 'all' || normalizeBranchId(v.branch) === activeBranch) {
        filtered[k] = v;
      }
    }
    return filtered;
  }, [schedules, activeBranch, users]);

  // Known patients aggregated across rosters, waitlist, and attendance
  const knownPatientNames = useMemo(() => {
    const set = new Set<string>();
    // From waitlist
    waitlist.forEach((w) => {
      if (w.patientName?.trim()) set.add(w.patientName.trim());
    });
    // From patient attendance
    (Object.values(patientAttendanceRecords) as PatientAttendanceRecord[]).forEach((p) => {
      if (p?.patientName?.trim()) set.add(p.patientName.trim());
    });
    // From client profiles
    (Object.values(clientProfiles) as ClientProfile[]).forEach((cp) => {
      if (cp?.studentName?.trim()) set.add(cp.studentName.trim());
    });
    // From schedules slots
    (Object.values(schedules) as TherapistSchedule[]).forEach((sched) => {
      if (!sched || isParentScheduleEntry(sched.key, sched, users)) return;
      sched?.slots?.forEach((slot) => {
        (['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const).forEach((d) => {
          const val = slot[d];
          if (val && typeof val === 'string' && val.trim() && !slot.isBreak && !val.toLowerCase().includes('break')) {
            set.add(val.trim());
          }
        });
      });
    });
    return Array.from(set).sort();
  }, [waitlist, patientAttendanceRecords, clientProfiles, schedules, users]);

  // Available therapists for session assignment (clinical specialists only)
  const availableTherapistsList = useMemo(() => {
    return (Object.values(schedules) as TherapistSchedule[])
      .filter((t) => t && !isParentScheduleEntry(t.key, t, users))
      .map((t) => ({
        name: t.title || t.key,
        dept: t.department,
        branch: t.branch,
        shift: t.shift,
      }));
  }, [schedules, users]);

  // Modal states
  const [isAddTherapistOpen, setIsAddTherapistOpen] = useState<boolean>(false);
  const [isAddSlotOpen, setIsAddSlotOpen] = useState<boolean>(false);
  const [isManageUsersOpen, setIsManageUsersOpen] = useState<boolean>(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'profile' | 'theme' | 'shifts' | 'security' | 'accounts'>('profile');
  const [editingProfileUser, setEditingProfileUser] = useState<UserAccount | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [printModalMode, setPrintModalMode] = useState<'single' | 'all'>('single');
  const [isDualReceiptOpen, setIsDualReceiptOpen] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [printMode, setPrintMode] = useState<'single' | 'all'>('single');
  const [scheduleViewMode, setScheduleViewMode] = useState<'matrix' | 'analytics' | 'both'>('matrix');

  // Confirmation dialog state (prevents iframe alert/confirm blocking)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // Real-time synchronization & Offline-First Queue state
  const [isOnline, setIsOnline] = useState<boolean>(() => isOnlineNow());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => (isOnlineNow() ? 'connected' : 'offline'));
  const [syncStatusMsg, setSyncStatusMsg] = useState<string>(() =>
    isOnlineNow() ? 'Online (Synced)' : 'Offline Mode (Saving Locally)'
  );
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);
  const [isManualSyncing, setIsManualSyncing] = useState<boolean>(false);
  const isSyncingRef = React.useRef<boolean>(false);

  // Handle native browser print events
  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintMode('single');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  // 2. Real-Time Online Server Synchronization & Multi-Device SSE
  useEffect(() => {
    // Purge any stale parent schedule entries from Firestore on startup
    if (staleParentScheduleKeysRef.current.length > 0) {
      staleParentScheduleKeysRef.current.forEach((badKey) => {
        deleteScheduleFromFirestore(badKey).catch(() => {});
      });
      staleParentScheduleKeysRef.current = [];
    }

    // A. Fetch existing data from server on startup
    fetchServerClinicData().then((serverData) => {
      if (serverData) {
        const currentDeleted = loadFromStorage<string[]>(STORAGE_KEY_DELETED_USERS, []);
        const delSet = new Set(currentDeleted.map((d) => d.toLowerCase().trim()));
        let safeUsers: Record<string, UserAccount> = users;

        if (serverData.users) {
          const cleanedU = sanitizeUsers(serverData.users);
          if (cleanedU && Object.keys(cleanedU).length > 0) {
            safeUsers = {};
            for (const [k, u] of Object.entries(cleanedU)) {
              if (!delSet.has(k.toLowerCase().trim())) {
                safeUsers[k] = u && u.role === 'parent' ? { ...u, category: 'parent', staffKey: '' } : u;
              }
            }
            if (Object.keys(safeUsers).length > 0) {
              isSyncingRef.current = true;
              setUsers(safeUsers);
            }
          }
        }

        const currentDeletedT = loadFromStorage<string[]>(STORAGE_KEY_DELETED_THERAPISTS, []);
        const delTSet = new Set(currentDeletedT.map((d) => d.toLowerCase().trim()));
        const safeSched: ScheduleMap = {};
        const bogusServerKeys: string[] = [];
        if (serverData.schedules) {
          for (const [rk, rv] of Object.entries(serverData.schedules)) {
            if (rv && typeof rv === 'object' && isParentScheduleEntry(rk, rv as any, safeUsers)) {
              bogusServerKeys.push(rk);
            }
          }
          const cleanedS = sanitizeSchedules(serverData.schedules);
          for (const [k, s] of Object.entries(cleanedS || {})) {
            if (!delTSet.has(k.toLowerCase().trim()) && !isParentScheduleEntry(k, s, safeUsers)) {
              safeSched[k] = s;
            }
          }
        }

        // Reconcile with all users and initial rosters so every clinical therapist automatically appears (never parents)
        const { mergedSchedules, removedKeys } = reconcileTherapistSchedules(
          safeSched,
          safeUsers,
          INITIAL_SCHEDULE_DATA,
          currentDeletedT
        );

        const allBogusKeys = Array.from(new Set([...bogusServerKeys, ...removedKeys]));
        if (allBogusKeys.length > 0) {
          allBogusKeys.forEach((badKey) => {
            deleteScheduleFromFirestore(badKey).catch(() => {});
          });
          if (Object.keys(mergedSchedules).length > 0) {
            pushSchedulesToServer(mergedSchedules, undefined, 'System Cleanup').catch(() => {});
          }
        }

        if (Object.keys(mergedSchedules).length > 0) {
          isSyncingRef.current = true;
          setSchedules(mergedSchedules);
        }

        if (serverData.patientAttendance && typeof serverData.patientAttendance === 'object') {
          setPatientAttendanceRecords((prev) => {
            const merged = mergePatientAttendanceRecords(
              prev,
              serverData.patientAttendance!,
              getPendingRecordIdsSnapshot()
            );
            saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, merged);
            saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, merged).catch(() => {});
            return merged;
          });
        }

        if (serverData.waitlist && Array.isArray(serverData.waitlist)) {
          isSyncingRef.current = true;
          setWaitlist(serverData.waitlist);
        }

        if (serverData.receipts && Array.isArray(serverData.receipts) && serverData.receipts.length > 0) {
          const migrated = migrateReceiptsToGrn(serverData.receipts);
          setReceipts(migrated);
          saveToStorage(STORAGE_KEY_RECEIPTS, migrated);
          saveOfflineCollection(OFFLINE_COLLECTION_KEYS.RECEIPTS, migrated).catch(() => {});
        }

        if (serverData.clientProfiles && Object.keys(serverData.clientProfiles).length > 0) {
          setClientProfiles((prev) => {
            const merged = { ...prev, ...serverData.clientProfiles };
            saveToStorage(STORAGE_KEY_CLIENT_PROFILES, merged);
            saveOfflineCollection(OFFLINE_COLLECTION_KEYS.CLIENT_PROFILES, merged).catch(() => {});
            return merged;
          });
        }

        if (serverData.announcements && Array.isArray(serverData.announcements) && serverData.announcements.length > 0) {
          setAnnouncements(serverData.announcements);
          saveToStorage(STORAGE_KEY_ANNOUNCEMENTS, serverData.announcements);
          saveOfflineCollection(OFFLINE_COLLECTION_KEYS.ANNOUNCEMENTS, serverData.announcements).catch(() => {});
        }
      }
    });

    // Hydrate Schedules & Patient Attendance from IndexedDB on startup (preserves offline data)
    loadOfflineCollection<ScheduleMap>(OFFLINE_COLLECTION_KEYS.SCHEDULES, {}).then((idbSched) => {
      if (idbSched && Object.keys(idbSched).length > 0) {
        const { cleanedSchedules } = purgeParentSchedules(idbSched, users);
        if (Object.keys(cleanedSchedules).length > 0) {
          isSyncingRef.current = true;
          setSchedules((prev) => mergeSchedulesPreservingPending(cleanedSchedules, prev, getPendingRecordIdsSnapshot()));
        }
      }
    });
    loadOfflineCollection<Record<string, PatientAttendanceRecord>>(
      OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE,
      {}
    ).then((idbPatAtt) => {
      if (idbPatAtt && Object.keys(idbPatAtt).length > 0) {
        setPatientAttendanceRecords((prev) =>
          mergePatientAttendanceRecords(idbPatAtt, prev, getPendingRecordIdsSnapshot())
        );
      }
    });
    loadOfflineCollection<DualReceiptRecord[]>(OFFLINE_COLLECTION_KEYS.RECEIPTS, []).then((idbReceipts) => {
      if (idbReceipts && idbReceipts.length > 0) {
        setReceipts(migrateReceiptsToGrn(idbReceipts));
      }
    });
    loadOfflineCollection<Record<string, ClientProfile>>(OFFLINE_COLLECTION_KEYS.CLIENT_PROFILES, {}).then((idbProfiles) => {
      if (idbProfiles && Object.keys(idbProfiles).length > 0) {
        setClientProfiles((prev) => ({ ...prev, ...idbProfiles }));
      }
    });
    loadOfflineCollection<ClinicAnnouncement[]>(OFFLINE_COLLECTION_KEYS.ANNOUNCEMENTS, []).then((idbAnn) => {
      if (idbAnn && idbAnn.length > 0) {
        setAnnouncements(idbAnn);
      }
    });

    // Subscribe to Pending Sync Queue count updates & flush completions
    const unsubscribeQueue = onSyncQueueChanged((count) => {
      setPendingQueueCount(count);
    });
    const unsubscribeStatus = onRealtimeStatusChange((st, info) => {
      setSyncStatus(st);
      if (info) setSyncStatusMsg(info);
      setIsOnline(isOnlineNow());
    });
    const unsubscribeFlush = onSyncFlushCompleted((result) => {
      if (result.schedules) {
        isSyncingRef.current = true;
        setSchedules((prev) =>
          mergeSchedulesPreservingPending(result.schedules!, prev, getPendingRecordIdsSnapshot())
        );
      }
      if (result.patientAttendance) {
        setPatientAttendanceRecords((prev) => {
          const merged = mergePatientAttendanceRecords(
            result.patientAttendance!,
            prev,
            getPendingRecordIdsSnapshot()
          );
          saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, merged);
          return merged;
        });
      }
      if (result.synced > 0) {
        triggerToast(`Auto-Synced ${result.synced} offline record${result.synced === 1 ? '' : 's'} to Cloud!`);
      }
    });

    // B. Subscribe to real-time events stream (Server-Sent Events, BroadcastChannel, Firestore & Network)
    const unsubscribe = initRealtimeSync({
      onSchedulesUpdate: (payload: any) => {
        isSyncingRef.current = true;
        const cleaned = sanitizeSchedules(payload?.schedules || payload);
        if (cleaned && Object.keys(cleaned).length > 0) {
          const currentDeletedT = loadFromStorage<string[]>(STORAGE_KEY_DELETED_THERAPISTS, []);
          const delTSet = new Set(currentDeletedT.map((d) => d.toLowerCase().trim()));
          const safeSched: ScheduleMap = {};
          for (const [k, s] of Object.entries(cleaned)) {
            if (!delTSet.has(k.toLowerCase().trim()) && !isParentScheduleEntry(k, s, users)) {
              safeSched[k] = s;
            }
          }
          if (Object.keys(safeSched).length > 0) {
            setSchedules((prev) =>
              mergeSchedulesPreservingPending(prev, safeSched, getPendingRecordIdsSnapshot())
            );
          }
        }
      },
      onPatientAttendanceUpdate: (payload: any) => {
        const incoming = payload?.patientAttendance || payload;
        if (incoming && typeof incoming === 'object') {
          setPatientAttendanceRecords((prev) => {
            const merged = mergePatientAttendanceRecords(prev, incoming, getPendingRecordIdsSnapshot());
            saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, merged);
            saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, merged).catch(() => {});
            return merged;
          });
        }
      },
      onUsersUpdate: (payload: any) => {
        isSyncingRef.current = true;
        const cleaned = sanitizeUsers(payload?.users || payload);
        if (cleaned && Object.keys(cleaned).length > 0) {
          const currentDeleted = loadFromStorage<string[]>(STORAGE_KEY_DELETED_USERS, []);
          const delSet = new Set(currentDeleted.map((d) => d.toLowerCase().trim()));
          const safeUsers: Record<string, UserAccount> = {};
          for (const [k, u] of Object.entries(cleaned)) {
            if (!delSet.has(k.toLowerCase().trim())) {
              safeUsers[k] = u;
            }
          }
          setUsers(safeUsers);
          // Auto-reconcile schedules with updated users so newly created therapists appear immediately
          setSchedules((prevSched) => {
            const currentDeletedT = loadFromStorage<string[]>(STORAGE_KEY_DELETED_THERAPISTS, []);
            const { mergedSchedules, addedCount } = reconcileTherapistSchedules(
              prevSched,
              safeUsers,
              INITIAL_SCHEDULE_DATA,
              currentDeletedT
            );
            return addedCount > 0 ? mergedSchedules : prevSched;
          });
        }
      },
      onWaitlistUpdate: (payload: any) => {
        isSyncingRef.current = true;
        const wl = payload?.waitlist || payload;
        if (Array.isArray(wl)) {
          setWaitlist(wl);
          saveToStorage(STORAGE_KEY_WAITLIST, wl);
        }
      },
      onReceiptsUpdate: (payload: any) => {
        const list = payload?.receipts || payload;
        if (Array.isArray(list)) {
          const migrated = migrateReceiptsToGrn(list);
          setReceipts(migrated);
          saveToStorage(STORAGE_KEY_RECEIPTS, migrated);
        }
        if (payload?.clientProfiles && typeof payload.clientProfiles === 'object') {
          setClientProfiles((prev) => {
            const merged = { ...prev, ...payload.clientProfiles };
            saveToStorage(STORAGE_KEY_CLIENT_PROFILES, merged);
            return merged;
          });
        }
      },
      onClientProfilesUpdate: (payload: any) => {
        const profs = payload?.clientProfiles || payload;
        if (profs && typeof profs === 'object') {
          setClientProfiles((prev) => {
            const merged = { ...prev, ...profs };
            saveToStorage(STORAGE_KEY_CLIENT_PROFILES, merged);
            return merged;
          });
        }
      },
      onAnnouncementsUpdate: (payload: any) => {
        const anns = payload?.announcements || payload;
        if (Array.isArray(anns)) {
          setAnnouncements(anns);
          saveToStorage(STORAGE_KEY_ANNOUNCEMENTS, anns);
        }
      },
      onStatusChange: (status, info) => {
        setSyncStatus(status);
        if (info) setSyncStatusMsg(info);
        setIsOnline(isOnlineNow());
      },
      onNetworkChange: (online) => {
        setIsOnline(online);
        if (!online) {
          setSyncStatus('offline');
          triggerToast('Offline Mode — changes saved locally & queued for sync');
        }
      },
    });

    return () => {
      unsubscribe();
      unsubscribeQueue();
      unsubscribeStatus();
      unsubscribeFlush();
    };
  }, []);

  // LocalStorage, IndexedDB & Server Sync for Schedules
  useEffect(() => {
    saveToStorage(STORAGE_KEY_SCHEDULES, schedules);
    saveOfflineCollection(OFFLINE_COLLECTION_KEYS.SCHEDULES, schedules).catch(() => {});
    if (isSyncingRef.current) {
      isSyncingRef.current = false;
      return;
    }
    pushSchedulesToServer(schedules);
  }, [schedules]);

  // LocalStorage & Server Sync for Users
  useEffect(() => {
    saveToStorage(STORAGE_KEY_USERS, users);
    if (isSyncingRef.current) {
      isSyncingRef.current = false;
      return;
    }
    pushUsersToServer(users);
  }, [users]);

  useEffect(() => {
    saveToStorage(STORAGE_KEY_SESSION, currentUser);
  }, [currentUser]);

  useEffect(() => {
    saveToStorage('therapy_hub_theme_v1', theme);
  }, [theme]);

  // Ensure selected key is valid, is NOT a parent entry, and belongs to the active branch
  useEffect(() => {
    if (!currentUser) return;

    if (currentUser.role === 'staff') {
      // For staff/employee: lock active branch strictly to their assigned facility
      const userBranch = normalizeBranchId(currentUser.branch);
      if (activeBranch !== userBranch) {
        setActiveBranch(userBranch);
        saveToStorage('therapy_hub_active_branch_v1', userBranch);
      }
      setSelectedKey(currentUser.staffKey);
    } else if (currentUser.role !== 'parent') {
      // For admin / management: ensure selected specialist is valid & belongs to the active branch
      const isSelectedInvalid =
        !selectedKey ||
        !schedules[selectedKey] ||
        isParentScheduleEntry(selectedKey, schedules[selectedKey], users);

      if (activeBranch !== 'all') {
        const branchTherapists = (Object.values(schedules) as TherapistSchedule[]).filter(
          (t) => t && !isParentScheduleEntry(t.key, t, users) && normalizeBranchId(t.branch) === activeBranch
        );
        const isCurrentInBranch = !isSelectedInvalid && branchTherapists.some((t) => t.key === selectedKey);
        if (!isCurrentInBranch && branchTherapists.length > 0) {
          setSelectedKey(branchTherapists[0].key);
        }
      } else {
        const validKeys = Object.keys(schedules).filter(
          (k) => !isParentScheduleEntry(k, schedules[k], users)
        );
        if (isSelectedInvalid && validKeys.length > 0) {
          setSelectedKey(validKeys[0]);
        }
      }
    }
  }, [currentUser, schedules, activeBranch, selectedKey, users]);

  // 3. Helper toast notification
  const triggerToast = (msg: string = 'Saved Successfully') => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // 4. Authentication & Automated Parent Portal / GRN / Announcement Handlers
  const handleLoginSuccess = (user: UserAccount) => {
    const safeName = user.name || user.username || 'User';
    const safeUser: UserAccount = {
      ...user,
      name: safeName,
      avatarInitials:
        user.avatarInitials ||
        (safeName.trim() ? safeName.trim().charAt(0).toUpperCase() : 'U'),
    };
    setCurrentUser(safeUser);

    if (safeUser.role === 'parent') {
      const targetBranch = normalizeBranchId(safeUser.branch);
      setActiveBranch(targetBranch);
      saveToStorage('therapy_hub_active_branch_v1', targetBranch);
      triggerToast(`Welcome to Parent Portal, ${safeName} (${normalizeGrn(safeUser.grn || safeUser.username)})`);
      return;
    }

    // Sync active branch to selected gateway branch or assigned user branch
    const targetBranch: BranchId = gatewayBranch || normalizeBranchId(user.branch);
    setActiveBranch(targetBranch);
    saveToStorage('therapy_hub_active_branch_v1', targetBranch);

    if (user.role === 'staff') {
      setSelectedKey(user.staffKey);
    }
    triggerToast(`Welcome to ${targetBranch === 'johar' ? 'Johar Main Branch' : 'PECHS Branch'}, ${safeName}`);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setGatewayBranch(null); // Return to Branch Selection screen on logout
    setLoginMode('staff');
    localStorage.removeItem(STORAGE_KEY_SESSION);
  };

  // Automation Trigger on Receipt Creation / Update:
  // 1) Normalizes/assigns canonical GRN (GR-1001+)
  // 2) Upserts ClientProfile linked strictly to GRN
  // 3) Auto-creates or updates Parent Portal UserAccount (User ID = GRN, auto Password)
  // 4) Stamps dayGrns on matching live schedule slots and syncs everything across cloud/offline
  const handleIssueReceiptWithParentAutomation = (rawReceipt: DualReceiptRecord) => {
    const grn =
      normalizeGrn(rawReceipt.grn || rawReceipt.receiptNo) ||
      generateNextGrn(receipts, clientProfiles, users, 1005);
    const isJohar =
      rawReceipt.branchId === 'johar' ||
      rawReceipt.branchSubtitle?.toLowerCase().includes('johar');
    const branchId: 'johar' | 'pechs' = isJohar ? 'johar' : 'pechs';
    const studentName = (rawReceipt.studentName || rawReceipt.receivedFrom || 'Student').trim();
    const guardianName = (rawReceipt.receivedFrom || studentName).trim();

    const canonicalReceipt: DualReceiptRecord = {
      ...rawReceipt,
      grn,
      receiptNo: grn,
      receivedFrom: guardianName,
      studentName,
      parentPhone: (rawReceipt.parentPhone || '').trim(),
      branchId,
      updatedAt: new Date().toISOString(),
      createdAt: rawReceipt.createdAt || new Date().toISOString(),
    };

    const nextReceipts = (() => {
      const idx = receipts.findIndex((r) => r.id === canonicalReceipt.id);
      if (idx >= 0) {
        const copy = [...receipts];
        copy[idx] = canonicalReceipt;
        return copy;
      }
      return [canonicalReceipt, ...receipts];
    })();

    setReceipts(nextReceipts);
    saveToStorage(STORAGE_KEY_RECEIPTS, nextReceipts);

    const existingProf = clientProfiles[grn];
    const updatedProfile: ClientProfile = {
      grn,
      studentName,
      guardianName,
      prefix: canonicalReceipt.prefix || existingProf?.prefix,
      phone: canonicalReceipt.parentPhone || existingProf?.phone || '',
      branch: branchId,
      branchName: branchId === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch',
      sessionTimetable:
        canonicalReceipt.sessionTimetable?.length
          ? canonicalReceipt.sessionTimetable
          : existingProf?.sessionTimetable || [],
      latestReceiptId: canonicalReceipt.id,
      latestBillingMonth: canonicalReceipt.billingMonth || existingProf?.latestBillingMonth,
      createdAt: existingProf?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const nextProfiles: Record<string, ClientProfile> = {
      ...clientProfiles,
      [grn]: updatedProfile,
    };
    setClientProfiles(nextProfiles);
    saveToStorage(STORAGE_KEY_CLIENT_PROFILES, nextProfiles);

    const uKey = grn.toLowerCase();
    const existingParent =
      users[uKey] ||
      (Object.values(users) as UserAccount[]).find(
        (u) => u.role === 'parent' && normalizeGrn(u.grn || u.username) === grn
      );
    const isNewAccount = !existingParent;
    const parentUser: UserAccount = {
      ...(existingParent || {}),
      username: existingParent?.username || uKey,
      name: `${studentName} (Parent)`,
      pass: existingParent?.pass || generateSecureParentPassword(),
      role: 'parent',
      category: 'parent',
      title: `Parent Portal • ${grn}`,
      staffKey: '',
      avatarInitials: studentName.charAt(0).toUpperCase() || 'P',
      branch: branchId === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch',
      grn,
      studentName,
      guardianName,
      parentPhone: canonicalReceipt.parentPhone || existingParent?.parentPhone || '',
    };

    const nextUsers: Record<string, UserAccount> = {
      ...users,
      [parentUser.username.toLowerCase()]: parentUser,
    };
    setUsers(nextUsers);
    saveToStorage(STORAGE_KEY_USERS, nextUsers);

    // Correlate matching student slots in schedules with dayGrns so live roster links directly by GRN
    const cleanMatch = studentName.replace(/^(mr\.|ms\.|mrs\.|master|baby|dr\.)\s+/i, '').trim().toLowerCase();
    let schedulesChanged = false;
    const nextSchedules: ScheduleMap = { ...schedules };
    if (cleanMatch.length >= 3) {
      Object.entries(nextSchedules).forEach(([tKey, sched]) => {
        if (!sched || !Array.isArray(sched.slots)) return;
        let tModified = false;
        const updatedSlots = sched.slots.map((slot) => {
          if (!slot || slot.isBreak) return slot;
          let slotMod = false;
          const nextDayGrns = { ...(slot.dayGrns || {}) };
          (['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const).forEach((d) => {
            const cellName = (slot[d] || '').trim().toLowerCase();
            if (cellName && (cellName === cleanMatch || cellName.includes(cleanMatch)) && nextDayGrns[d] !== grn) {
              nextDayGrns[d] = grn;
              slotMod = true;
            }
          });
          if (slotMod) {
            tModified = true;
            schedulesChanged = true;
            return { ...slot, dayGrns: nextDayGrns };
          }
          return slot;
        });
        if (tModified) {
          nextSchedules[tKey] = { ...sched, slots: updatedSlots };
        }
      });
    }
    if (schedulesChanged) {
      setSchedules(nextSchedules);
      saveToStorage(STORAGE_KEY_SCHEDULES, nextSchedules);
      pushSchedulesToServer(nextSchedules, undefined, currentUser?.name);
    }

    pushReceiptsToServer(nextReceipts, nextProfiles, currentUser?.name);
    pushUsersToServer(nextUsers, undefined, currentUser?.name);

    return { receipt: canonicalReceipt, parentUser, isNewAccount };
  };

  const handleDeleteReceipt = (receiptId: string) => {
    const nextReceipts = receipts.filter((r) => r.id !== receiptId);
    setReceipts(nextReceipts);
    saveToStorage(STORAGE_KEY_RECEIPTS, nextReceipts);
    pushReceiptsToServer(nextReceipts, clientProfiles, currentUser?.name, receiptId);
  };

  const handleResetParentPassword = (grn: string): UserAccount | null => {
    const cleanGrn = normalizeGrn(grn);
    const uKey = cleanGrn.toLowerCase();
    const existing =
      users[uKey] ||
      (Object.values(users) as UserAccount[]).find(
        (u) => u.role === 'parent' && normalizeGrn(u.grn || u.username) === cleanGrn
      );
    if (!existing) {
      triggerToast(`No Parent account found for ${cleanGrn}`);
      return null;
    }
    const newPass = generateSecureParentPassword();
    const updatedUser: UserAccount = {
      ...existing,
      pass: newPass,
      passwordChangedAt: new Date().toISOString(),
    };
    const nextUsers = {
      ...users,
      [existing.username.toLowerCase()]: updatedUser,
    };
    setUsers(nextUsers);
    saveToStorage(STORAGE_KEY_USERS, nextUsers);
    pushUsersToServer(nextUsers, undefined, currentUser?.name);
    triggerToast(`New password generated for ${cleanGrn}: ${newPass}`);
    return updatedUser;
  };

  const handleParentChangeOwnPassword = (newPassword: string) => {
    if (!currentUser || currentUser.role !== 'parent') return;
    const key = currentUser.username.toLowerCase();
    const updatedUser: UserAccount = {
      ...currentUser,
      pass: newPassword,
      passwordChangedAt: new Date().toISOString(),
    };
    const nextUsers = {
      ...users,
      [key]: updatedUser,
    };
    setCurrentUser(updatedUser);
    setUsers(nextUsers);
    saveToStorage(STORAGE_KEY_USERS, nextUsers);
    pushUsersToServer(nextUsers, undefined, currentUser.name);
    triggerToast('Parent Portal password updated successfully!');
  };

  const handleSaveAnnouncement = (ann: ClinicAnnouncement) => {
    const updated = [ann, ...announcements.filter((a) => a.id !== ann.id)];
    setAnnouncements(updated);
    saveToStorage(STORAGE_KEY_ANNOUNCEMENTS, updated);
    pushAnnouncementsToServer(updated, currentUser?.name);
    triggerToast('Notice published live to Parent Portals!');
  };

  const handleDeleteAnnouncement = (annId: string) => {
    const updated = announcements.filter((a) => a.id !== annId);
    setAnnouncements(updated);
    saveToStorage(STORAGE_KEY_ANNOUNCEMENTS, updated);
    pushAnnouncementsToServer(updated, currentUser?.name, annId);
    triggerToast('Announcement removed.');
  };

  const allTherapistsList = React.useMemo(() => {
    const list = Object.values(schedules || {}) as TherapistSchedule[];
    return list.filter((t) =>
      Boolean(t && t.key && t.title && !isParentScheduleEntry(t.key, t, users))
    );
  }, [schedules, users]);

  // Helper: ignore empty/break labels when auto-registering scheduled children to Parent Portal
  const isNonPatientCellLabel = (raw?: string): boolean => {
    const clean = (raw || '').trim();
    if (!clean || clean.length < 2) return true;
    return /^(break|lunch|prayer|lunch\s*\/\s*prayer\s*break|off|vacant|empty|open|available|n\/a|na|-+|—+)$/i.test(clean);
  };

  // Automatically resolves existing GRN or creates a brand-new GRN + ClientProfile + Parent Portal account
  // whenever a child/student is scheduled under any clinical therapist.
  const ensureParentAccountsForScheduledPatients = (
    items: Array<{
      studentName: string;
      branchHint?: string;
      guardianName?: string;
      contactNumber?: string;
    }>
  ): Map<string, { grn: string; isNew: boolean }> => {
    const resultMap = new Map<string, { grn: string; isNew: boolean }>();
    const nextProfiles: Record<string, ClientProfile> = { ...clientProfiles };
    const nextUsers: Record<string, UserAccount> = { ...users };
    let profilesChanged = false;
    let usersChanged = false;
    const nowIso = new Date().toISOString();

    for (const item of items) {
      const cleanName = (item.studentName || '').trim();
      if (isNonPatientCellLabel(cleanName)) continue;
      const nameKey = cleanName.toLowerCase();
      if (resultMap.has(nameKey)) continue;

      let grn = findExistingGrnForClient(cleanName, item.contactNumber, receipts, nextProfiles, nextUsers);
      let isNew = false;

      const branchId: 'johar' | 'pechs' =
        normalizeBranchId(item.branchHint || activeBranch) === 'pechs' ? 'pechs' : 'johar';
      const branchLabel = branchId === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch';

      if (!grn) {
        grn = generateNextGrn(receipts, nextProfiles, nextUsers, 1005);
        isNew = true;
      }

      if (!nextProfiles[grn]) {
        nextProfiles[grn] = {
          grn,
          studentName: cleanName,
          guardianName: item.guardianName?.trim() || cleanName,
          phone: item.contactNumber?.trim() || '',
          branch: branchId,
          branchName: branchLabel,
          sessionTimetable: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        profilesChanged = true;
      } else if (item.contactNumber && !nextProfiles[grn].phone) {
        nextProfiles[grn] = {
          ...nextProfiles[grn],
          phone: item.contactNumber.trim(),
          updatedAt: nowIso,
        };
        profilesChanged = true;
      }

      const uKey = grn.toLowerCase();
      const existingParent =
        nextUsers[uKey] ||
        (Object.values(nextUsers) as UserAccount[]).find(
          (u) => u && u.role === 'parent' && normalizeGrn(u.grn || u.username) === grn
        );

      if (!existingParent) {
        isNew = true;
        const prof = nextProfiles[grn];
        nextUsers[uKey] = {
          username: uKey,
          name: `${prof.studentName || cleanName} (Parent)`,
          pass: generateSecureParentPassword(),
          role: 'parent',
          category: 'parent',
          title: `Parent Portal • ${grn}`,
          staffKey: '',
          avatarInitials: (prof.studentName || cleanName).charAt(0).toUpperCase() || 'P',
          branch: prof.branchName || branchLabel,
          grn,
          studentName: prof.studentName || cleanName,
          guardianName: prof.guardianName || cleanName,
          parentPhone: prof.phone || item.contactNumber || '',
        };
        usersChanged = true;
      }

      resultMap.set(nameKey, { grn, isNew });
    }

    if (profilesChanged) {
      setClientProfiles(nextProfiles);
      saveToStorage(STORAGE_KEY_CLIENT_PROFILES, nextProfiles);
      saveOfflineCollection(OFFLINE_COLLECTION_KEYS.CLIENT_PROFILES, nextProfiles).catch(() => {});
      pushClientProfilesToServer(nextProfiles, currentUser?.name);
    }

    if (usersChanged) {
      isSyncingRef.current = true;
      setUsers(nextUsers);
      saveToStorage(STORAGE_KEY_USERS, nextUsers);
      pushUsersToServer(nextUsers, undefined, currentUser?.name);
    }

    return resultMap;
  };

  // 5. Schedule Modification Handlers
  const activeStaffKey =
    currentUser?.role === 'staff' ? currentUser.staffKey : selectedKey;
  const activeSchedule: TherapistSchedule =
    schedules[activeStaffKey] ||
    allTherapistsList.find((t) => t.key === selectedKey) ||
    allTherapistsList[0] ||
    INITIAL_SCHEDULE_DATA['MS SHAWANA'];
  const isAdmin = currentUser?.role === 'admin' || currentUser?.category === 'admin';
  const isManagement = currentUser?.role === 'management' || currentUser?.category === 'management';
  const isPrivileged = isAdmin || isManagement;
  const canAccessAttendance = isAdmin || (currentUser?.permissions?.attendance ?? true);
  const canAccessPatientAttendance = isAdmin || (currentUser?.permissions?.patientAttendance ?? true);
  const canAccessChat = isAdmin || (currentUser?.permissions?.chat ?? true);
  const canAccessDocs = isAdmin || (currentUser?.permissions?.files ?? true);

  const commitSlotMutation = (
    action: 'create' | 'update' | 'delete',
    therapistKey: string,
    recordId: string,
    updatedSchedule: TherapistSchedule,
    slot?: ScheduleSlot,
    shift?: string
  ) => {
    const nextSchedules: ScheduleMap = {
      ...schedules,
      [therapistKey]: updatedSchedule,
    };
    isSyncingRef.current = true;
    setSchedules(nextSchedules);
    saveToStorage(STORAGE_KEY_SCHEDULES, nextSchedules);

    syncSlotScheduleMutation({
      action,
      therapistKey,
      recordId,
      slot,
      shift,
      scheduleSnapshot: updatedSchedule,
      allSchedules: nextSchedules,
      modifiedBy: currentUser?.name,
    }).then((res) => {
      if (res.synced) {
        isSyncingRef.current = true;
        setSchedules(res.schedules);
      }
    });
  };

  const handleUpdateSlotTime = (slotIndex: number, newTime: string) => {
    if (!isAdmin || !activeSchedule) return;
    const current = schedules[activeStaffKey];
    if (!current || !current.slots[slotIndex]) return;
    const updatedSlots = [...current.slots];
    const updatedSlot: ScheduleSlot = {
      ...updatedSlots[slotIndex],
      time: newTime,
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };
    updatedSlots[slotIndex] = updatedSlot;
    commitSlotMutation('update', activeStaffKey, updatedSlot.id, { ...current, slots: updatedSlots }, updatedSlot);
  };

  const handleUpdateSlotDayTime = (slotIndex: number, day: DayKey, newTime: string) => {
    if (!isAdmin || !activeSchedule) return;
    const current = schedules[activeStaffKey];
    if (!current || !current.slots[slotIndex]) return;
    const updatedSlots = [...current.slots];
    const slot = updatedSlots[slotIndex];
    const dayTimes = { ...(slot.dayTimes || {}) };
    dayTimes[day] = newTime;
    const updatedSlot: ScheduleSlot = {
      ...slot,
      dayTimes,
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };
    updatedSlots[slotIndex] = updatedSlot;
    commitSlotMutation('update', activeStaffKey, updatedSlot.id, { ...current, slots: updatedSlots }, updatedSlot);
    triggerToast(
      isOnlineNow()
        ? `Timing updated for ${day.toUpperCase()}`
        : `Timing updated for ${day.toUpperCase()} (Saved offline)`
    );
  };

  const handleAddSlotForDay = (day: DayKey, customTime?: string, patientName?: string) => {
    if (!isAdmin || !activeSchedule) return;
    const current = schedules[activeStaffKey];
    if (!current) return;

    const lastTime = getLastSlotTiming(activeSchedule, day);
    const computedTime = customTime || (lastTime ? calculateNextSlotTime(lastTime, 45) : '09:45 AM - 10:30 AM');
    const cleanPatient = (patientName || '').trim();
    let linkedGrnInfo: { grn: string; isNew: boolean } | undefined;

    if (cleanPatient && !isNonPatientCellLabel(cleanPatient)) {
      const res = ensureParentAccountsForScheduledPatients([
        { studentName: cleanPatient, branchHint: current.branch },
      ]);
      linkedGrnInfo = res.get(cleanPatient.toLowerCase());
    }

    const newSlot: ScheduleSlot = {
      id: generateUUID(),
      time: computedTime,
      isBreak: false,
      mon: '',
      tue: '',
      wed: '',
      thu: '',
      fri: '',
      sat: '',
      dayTimes: {
        [day]: computedTime,
      },
      ...(linkedGrnInfo ? { dayGrns: { [day]: linkedGrnInfo.grn } } : {}),
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };
    if (cleanPatient) {
      newSlot[day] = cleanPatient;
    }

    commitSlotMutation(
      'create',
      activeStaffKey,
      newSlot.id,
      { ...current, slots: [...current.slots, newSlot] },
      newSlot
    );

    if (cleanPatient && linkedGrnInfo) {
      triggerToast(
        linkedGrnInfo.isNew
          ? `Scheduled "${cleanPatient}" (${day.toUpperCase()}) & created Parent Portal (${linkedGrnInfo.grn})!`
          : `Scheduled "${cleanPatient}" (${day.toUpperCase()}) & synced to Parent Portal (${linkedGrnInfo.grn})!`
      );
    } else if (cleanPatient) {
      triggerToast(`Enrolled "${cleanPatient}" for ${day.toUpperCase()} into Schedule & Patient Attendance!`);
    } else {
      triggerToast(
        isOnlineNow()
          ? `Added new slot for ${day.toUpperCase()} (${computedTime})`
          : `Added slot offline for ${day.toUpperCase()} — queued for sync`
      );
    }
  };

  const handleUpdateSlotCell = (slotIndex: number, day: DayKey, value: string) => {
    if (!isAdmin || !activeSchedule) return;
    const current = schedules[activeStaffKey];
    if (!current || !current.slots[slotIndex]) return;
    const trimmedVal = value.trim();

    const prevSlot = current.slots[slotIndex];
    const nextDayGrns = { ...(prevSlot.dayGrns || {}) };
    let linkedGrnInfo: { grn: string; isNew: boolean } | undefined;

    if (trimmedVal && !prevSlot.isBreak && !isNonPatientCellLabel(trimmedVal)) {
      const res = ensureParentAccountsForScheduledPatients([
        { studentName: trimmedVal, branchHint: current.branch },
      ]);
      linkedGrnInfo = res.get(trimmedVal.toLowerCase());
      if (linkedGrnInfo) {
        nextDayGrns[day] = linkedGrnInfo.grn;
      }
    } else {
      delete nextDayGrns[day];
    }

    const updatedSlots = [...current.slots];
    const updatedSlot: ScheduleSlot = {
      ...prevSlot,
      [day]: value,
      dayGrns: nextDayGrns,
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };
    updatedSlots[slotIndex] = updatedSlot;
    commitSlotMutation('update', activeStaffKey, updatedSlot.id, { ...current, slots: updatedSlots }, updatedSlot);

    // Automatically sync enrolled patient into Patient Attendance records
    if (trimmedVal) {
      const slotId = updatedSlot.id || slotIndex;
      const next = { ...patientAttendanceRecords };
      const changed: PatientAttendanceRecord[] = [];

      Object.keys(next).forEach((k) => {
        const rec = next[k];
        if (
          rec &&
          rec.therapistKey === activeStaffKey &&
          rec.dayKey === day &&
          (rec.id.includes(`_${activeStaffKey}_${slotId}`) || rec.id.endsWith(`_${activeStaffKey}_${slotIndex}`))
        ) {
          const updatedRec: PatientAttendanceRecord = {
            ...rec,
            patientName: trimmedVal,
            isRemoved: false,
            lastModifiedBy: currentUser.name,
            syncStatus: 'pending',
            updatedAt: new Date().toISOString(),
          };
          next[k] = updatedRec;
          changed.push(updatedRec);
        }
      });

      if (changed.length > 0) {
        handleUpdatePatientAttendanceRecords(next, undefined, changed);
      }

      triggerToast(
        linkedGrnInfo
          ? linkedGrnInfo.isNew
            ? `Scheduled "${trimmedVal}" (${day.toUpperCase()}) & auto-created Parent Portal (${linkedGrnInfo.grn})!`
            : `Scheduled "${trimmedVal}" (${day.toUpperCase()}) & synced to Parent Portal (${linkedGrnInfo.grn})!`
          : `Enrolled "${trimmedVal}" into ${day.toUpperCase()} slot & automatically synced to Patient Attendance!`
      );
    }
  };

  const handleToggleSlotOffStatus = (
    slotIndex: number,
    day: DayKey,
    isOff: boolean,
    reason?: string
  ) => {
    if (!activeSchedule) return;
    const current = schedules[activeStaffKey];
    if (!current) return;
    const currentSlot = current.slots[slotIndex];
    if (!currentSlot) return;
    const patientName = currentSlot[day] || '';
    const todayStr = new Date().toISOString().split('T')[0];

    const offData = isOff
      ? {
          isOff: true,
          reason: reason?.trim() || 'Absent / On Leave',
          date: todayStr,
          markedBy: currentUser.name,
          markedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }
      : { isOff: false };

    const updatedSlots = [...current.slots];
    const prevOff = updatedSlots[slotIndex].slotOffStatus || {};
    const updatedSlot: ScheduleSlot = {
      ...updatedSlots[slotIndex],
      slotOffStatus: {
        ...prevOff,
        [day]: offData,
      },
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };
    updatedSlots[slotIndex] = updatedSlot;
    commitSlotMutation('update', activeStaffKey, updatedSlot.id, { ...current, slots: updatedSlots }, updatedSlot);

    // Auto sync to today's patient attendance register
    const daysMap: Record<number, DayKey> = { 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat' };
    const todayDayKey = daysMap[new Date().getDay()];
    if (day === todayDayKey && patientName.trim()) {
      const next = { ...patientAttendanceRecords };
      const changed: PatientAttendanceRecord[] = [];
      Object.keys(next).forEach((key) => {
        const rec = next[key];
        if (
          rec &&
          rec.therapistKey === activeStaffKey &&
          rec.dayKey === day &&
          rec.date === todayStr &&
          rec.patientName.toLowerCase() === patientName.toLowerCase().trim()
        ) {
          const updatedRec: PatientAttendanceRecord = {
            ...rec,
            status: isOff ? 'absent' : 'unmarked',
            notes: isOff ? `Off from schedule: ${reason || 'Absent'}` : '',
            markedBy: currentUser.name,
            markedAt: new Date().toISOString(),
            syncStatus: 'pending',
            updatedAt: new Date().toISOString(),
          };
          next[key] = updatedRec;
          changed.push(updatedRec);
        }
      });
      if (changed.length > 0) {
        handleUpdatePatientAttendanceRecords(next, undefined, changed);
      }
    }

    if (isOff) {
      triggerToast(
        `Marked "${patientName || 'Slot'}" as OFF / ABSENT for ${day.toUpperCase()} (${reason || 'Absent'}). Therapist can now see it in portal!`
      );
    } else {
      triggerToast(
        `Restored "${patientName || 'Slot'}" to active attendance for ${day.toUpperCase()}`
      );
    }
  };

  const handleToggleBreak = (slotIndex: number) => {
    if (!isAdmin || !activeSchedule) return;
    const current = schedules[activeStaffKey];
    if (!current || !current.slots[slotIndex]) return;

    const updatedSlots = [...current.slots];
    const slot = updatedSlots[slotIndex];
    const newBreakState = !slot.isBreak;

    const updatedSlot: ScheduleSlot = {
      ...slot,
      isBreak: newBreakState,
      mon: newBreakState ? 'BREAK' : '',
      tue: newBreakState ? 'BREAK' : '',
      wed: newBreakState ? 'BREAK' : '',
      thu: newBreakState ? 'BREAK' : '',
      fri: newBreakState ? 'BREAK' : '',
      sat: newBreakState ? 'BREAK' : '',
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };
    updatedSlots[slotIndex] = updatedSlot;
    commitSlotMutation('update', activeStaffKey, updatedSlot.id, { ...current, slots: updatedSlots }, updatedSlot);
    triggerToast('Slot converted successfully');
  };

  const handleDeleteSlot = (slotIndex: number) => {
    if (!isAdmin || !activeSchedule) return;

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Time Slot',
      message: 'Are you sure you want to delete this time slot from the schedule?',
      onConfirm: () => {
        const current = schedules[activeStaffKey];
        if (!current) return;
        const targetSlot = current.slots[slotIndex];
        const updatedSlots = current.slots.filter((_, i) => i !== slotIndex);
        commitSlotMutation(
          'delete',
          activeStaffKey,
          targetSlot?.id || `slot-${slotIndex}`,
          { ...current, slots: updatedSlots },
          targetSlot
        );
        triggerToast(isOnlineNow() ? 'Time slot removed' : 'Time slot removed offline — queued for sync');
      },
    });
  };

  const handleAddSlot = (newSlot: ScheduleSlot) => {
    if (!isAdmin || !activeSchedule) return;
    const current = schedules[activeStaffKey];
    if (!current) return;

    const dayKeys: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const patientsToLink = !newSlot.isBreak
      ? dayKeys
          .map((d) => (newSlot[d] || '').trim())
          .filter((name) => !isNonPatientCellLabel(name))
          .map((studentName) => ({ studentName, branchHint: current.branch }))
      : [];

    const linkedMap = patientsToLink.length > 0 ? ensureParentAccountsForScheduledPatients(patientsToLink) : new Map();
    const nextDayGrns: Partial<Record<DayKey, string>> = { ...(newSlot.dayGrns || {}) };
    if (!newSlot.isBreak) {
      dayKeys.forEach((d) => {
        const val = (newSlot[d] || '').trim();
        const found = val ? linkedMap.get(val.toLowerCase()) : undefined;
        if (found) {
          nextDayGrns[d] = found.grn;
        }
      });
    }

    const stampedSlot: ScheduleSlot = {
      ...newSlot,
      id: newSlot.id || generateUUID(),
      dayGrns: nextDayGrns,
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };
    commitSlotMutation(
      'create',
      activeStaffKey,
      stampedSlot.id,
      { ...current, slots: [...current.slots, stampedSlot] },
      stampedSlot
    );
    triggerToast(
      linkedMap.size > 0
        ? 'New slot added & synced directly to Parent Portal!'
        : isOnlineNow()
        ? 'New time slot added'
        : 'New slot saved offline — queued for sync'
    );
  };

  const handleUpdateShift = (newShift: string) => {
    if (!isAdmin || !activeSchedule) return;
    const current = schedules[activeStaffKey];
    if (!current) return;
    commitSlotMutation(
      'update',
      activeStaffKey,
      `shift:${activeStaffKey}`,
      { ...current, shift: newShift },
      undefined,
      newShift
    );
    triggerToast('Shift timings updated');
  };

  const handleAddTherapist = (newTherapist: TherapistSchedule, newUser?: UserAccount) => {
    if (!isPrivileged) return;

    const cleanKey = (newTherapist.key || newTherapist.title).trim().toUpperCase();

    // 1. Remove from deleted blacklist if re-created
    setDeletedTherapistKeys((prev) => {
      const updated = prev.filter((k) => k.toLowerCase().trim() !== cleanKey.toLowerCase());
      saveToStorage(STORAGE_KEY_DELETED_THERAPISTS, updated);
      return updated;
    });

    const fullSchedule: TherapistSchedule = {
      ...newTherapist,
      key: cleanKey,
      title: newTherapist.title || cleanKey,
    };

    setSchedules((prev) => {
      const updated = {
        ...prev,
        [cleanKey]: fullSchedule,
      };
      saveToStorage(STORAGE_KEY_SCHEDULES, updated);
      pushSchedulesToServer(updated, undefined, currentUser?.name);
      return updated;
    });
    setSelectedKey(cleanKey);

    // 2. If user account was also provided (e.g. from AddTherapistModal), create login account
    if (newUser) {
      const cleanUser = newUser.username.trim().toLowerCase();
      setDeletedUsernames((prev) => {
        const updated = prev.filter((u) => u.toLowerCase().trim() !== cleanUser);
        saveToStorage(STORAGE_KEY_DELETED_USERS, updated);
        return updated;
      });

      setUsers((prev) => {
        const updated = {
          ...prev,
          [cleanUser]: {
            ...newUser,
            staffKey: cleanKey,
          },
        };
        saveToStorage(STORAGE_KEY_USERS, updated);
        pushUsersToServer(updated);
        return updated;
      });
    }

    triggerToast(`Specialist ${newTherapist.title} added successfully!`);
  };

  const handleDeleteTherapist = (therapistKey: string) => {
    if (!isPrivileged) return;

    const targetKey =
      Object.keys(schedules).find((k) => k.toLowerCase().trim() === therapistKey.toLowerCase().trim()) || therapistKey;

    const keys = Object.keys(schedules);
    if (keys.length <= 1) {
      triggerToast('Cannot delete the only therapist');
      return;
    }

    const therapistTitle = schedules[targetKey]?.title || targetKey;

    setConfirmDialog({
      isOpen: true,
      title: 'Remove Specialist Roster',
      message: `Are you sure you want to permanently remove specialist '${therapistTitle}'? This will remove them from Selected Specialists and all schedule rosters across all devices.`,
      onConfirm: () => {
        const cleanKey = targetKey.toLowerCase().trim();

        // 1. Add to permanent deleted blacklist so Firestore/server never resurrects it
        setDeletedTherapistKeys((prev) => {
          const updated = Array.from(new Set([...prev, targetKey, cleanKey]));
          saveToStorage(STORAGE_KEY_DELETED_THERAPISTS, updated);
          return updated;
        });

        // 2. Remove from schedules state & local storage
        let nextSelected = '';
        setSchedules((prev) => {
          const copy = { ...prev };
          delete copy[targetKey];
          delete copy[cleanKey];
          for (const k of Object.keys(copy)) {
            if (k.toLowerCase().trim() === cleanKey) {
              delete copy[k];
            }
          }
          saveToStorage(STORAGE_KEY_SCHEDULES, copy);
          const remainingKeys = Object.keys(copy);
          nextSelected = remainingKeys[0] || '';
          return copy;
        });

        if (nextSelected) {
          setSelectedKey(nextSelected);
        }

        // 3. Push to Firestore and server with deletedKey
        pushSchedulesToServer(schedules, undefined, currentUser?.name, targetKey);

        triggerToast(`Specialist '${therapistTitle}' removed successfully`);
      },
    });
  };

  const handleAddUser = (newUser: UserAccount, newSchedule?: TherapistSchedule) => {
    const cleanUser = newUser.username.trim().toLowerCase();

    // Remove from deleted blacklist if re-created
    setDeletedUsernames((prev) => {
      const updated = prev.filter((u) => u.toLowerCase().trim() !== cleanUser);
      saveToStorage(STORAGE_KEY_DELETED_USERS, updated);
      return updated;
    });

    // Check if newUser is a therapist or clinical specialist
    const isTherapist = isTherapistUser(newUser) || !!newSchedule;

    // Auto-generate specialist schedule roster if not already provided
    const targetSchedule = newSchedule || (isTherapist ? createDefaultTherapistSchedule(
      newUser.name,
      newUser.staffKey || newUser.name || newUser.username,
      newUser.branch || (activeBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch'),
      newUser.dept || newUser.title,
      newUser.shiftStart && newUser.shiftEnd ? `${newUser.shiftStart} TO ${newUser.shiftEnd}` : undefined
    ) : undefined);

    const userWithStaffKey: UserAccount = {
      ...newUser,
      category: isTherapist ? 'therapist' : newUser.category,
      staffKey: targetSchedule?.key ? targetSchedule.key : newUser.staffKey,
    };

    setUsers((prev) => {
      const updated = {
        ...prev,
        [cleanUser]: userWithStaffKey,
      };
      saveToStorage(STORAGE_KEY_USERS, updated);
      pushUsersToServer(updated);
      return updated;
    });

    if (targetSchedule && targetSchedule.key) {
      const schedKey = targetSchedule.key.trim().toUpperCase();

      // Remove from deleted therapist blacklist if re-created
      setDeletedTherapistKeys((prev) => {
        const updated = prev.filter((k) => k.toLowerCase().trim() !== schedKey.toLowerCase());
        saveToStorage(STORAGE_KEY_DELETED_THERAPISTS, updated);
        return updated;
      });

      setSchedules((prev) => {
        const updated = {
          ...prev,
          [schedKey]: {
            ...targetSchedule,
            key: schedKey,
          },
        };
        saveToStorage(STORAGE_KEY_SCHEDULES, updated);
        pushSchedulesToServer(updated, undefined, currentUser?.name);
        return updated;
      });

      // Immediately select newly created specialist so they are visible right away
      setSelectedKey(schedKey);

      // If active branch is different and user is Lead Admin, adjust to 'all' or specialist branch so it is immediately visible
      const targetBranchId = normalizeBranchId(targetSchedule.branch);
      if (activeBranch !== 'all' && activeBranch !== targetBranchId && isZohaibAdmin(currentUser)) {
        setActiveBranch('all');
      }

      triggerToast(`Specialist '${newUser.name}' added to Selected Specialists & Rosters!`);
      return;
    }

    triggerToast(`User account for ${newUser.name} created!`);
  };

  const handleUpdatePassword = (username: string, newPass: string) => {
    setUsers((prev) => {
      const target = prev[username];
      if (!target) return prev;
      const updated = {
        ...prev,
        [username]: {
          ...target,
          pass: newPass,
        },
      };
      saveToStorage(STORAGE_KEY_USERS, updated);
      pushUsersToServer(updated);
      return updated;
    });
    triggerToast(`Password updated for ${username}`);
  };

  const handleDeleteUser = (username: string) => {
    const cleanUser = username.trim().toLowerCase();
    if (cleanUser === 'zohaib') {
      triggerToast('Lead Admin Zohaib account cannot be deleted');
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Employee Account',
      message: `Are you sure you want to permanently delete employee account '@${username}'? All associated credentials will be removed.`,
      onConfirm: () => {
        // 1. Add to deleted blacklist permanently
        setDeletedUsernames((prev) => {
          const updated = Array.from(new Set([...prev, cleanUser]));
          saveToStorage(STORAGE_KEY_DELETED_USERS, updated);
          return updated;
        });

        // 2. Remove from users state & storage
        setUsers((prev) => {
          const copy = { ...prev };
          delete copy[cleanUser];
          delete copy[username];
          saveToStorage(STORAGE_KEY_USERS, copy);
          pushUsersToServer(copy);
          return copy;
        });

        // 3. Remove schedule roster if this user was a therapist
        setSchedules((prev) => {
          const copy = { ...prev };
          let changed = false;
          for (const [key, sched] of Object.entries(copy)) {
            const therapist = sched as TherapistSchedule;
            if (
              key.toLowerCase() === cleanUser ||
              therapist?.title?.toLowerCase().includes(cleanUser) ||
              therapist?.key?.toLowerCase() === cleanUser
            ) {
              delete copy[key];
              changed = true;
            }
          }
          if (changed) {
            saveToStorage(STORAGE_KEY_SCHEDULES, copy);
            pushSchedulesToServer(copy);
          }
          return copy;
        });

        deleteUserFromFirestore(cleanUser).catch(() => {});
        triggerToast(`Employee account '@${username}' deleted permanently`);
      },
    });
  };

  const handleUpdateUserPermissions = (username: string, permissions: UserPermissions) => {
    setUsers((prev) => {
      const target = prev[username];
      if (!target) return prev;
      const updated: UserAccount = {
        ...target,
        permissions,
      };
      if (currentUser && currentUser.username === username) {
        setCurrentUser(updated);
      }
      return {
        ...prev,
        [username]: updated,
      };
    });
    pushUsersToServer({
      ...users,
      [username]: {
        ...users[username],
        permissions,
      },
    });
    triggerToast(`Permissions updated for ${users[username]?.name || username}`);
  };

  const handleOpenEditProfileForUser = (targetUser: UserAccount) => {
    setSettingsInitialTab('profile');
    setEditingProfileUser(targetUser);
    setIsEditProfileOpen(true);
  };

  const handleOpenSettings = (tab: 'profile' | 'theme' | 'shifts' | 'security' | 'accounts' = 'profile') => {
    setSettingsInitialTab(tab);

    let matchedUser: UserAccount | null = null;
    if (activeSchedule) {
      const allUsersList = Object.values(users) as UserAccount[];
      matchedUser = allUsersList.find(
        (u) =>
          (u.staffKey && u.staffKey === activeStaffKey) ||
          (u.name && u.name.trim().toLowerCase() === (activeSchedule.title || '').trim().toLowerCase())
      ) || null;

      if (!matchedUser) {
        const cleanKey = activeStaffKey.toLowerCase().replace(/[^a-z0-9]/g, '');
        matchedUser = {
          username: cleanKey,
          name: activeSchedule.title,
          pass: '123456',
          role: 'staff',
          title: activeSchedule.title,
          staffKey: activeStaffKey,
          dept: activeSchedule.department,
          shiftStart: '12:30',
          shiftEnd: '18:00',
          branch: activeSchedule.branch || 'Johar Branch (Main Branch)',
          slotDuration: 45,
        };
      }
    } else if (currentUser) {
      matchedUser = currentUser;
    }

    setEditingProfileUser(matchedUser);
    setIsEditProfileOpen(true);
  };

  const handleOpenEditProfileForActiveTherapist = () => {
    handleOpenSettings('profile');
  };

  const handleSaveUserProfile = (
    oldUsername: string,
    updatedUser: UserAccount,
    scheduleUpdates?: { title: string; department: string; shift: string; branch: string }
  ) => {
    // 1. Update users dictionary (handling username rename cleanly if applicable)
    setUsers((prev) => {
      const copy = { ...prev };
      if (oldUsername !== updatedUser.username) {
        delete copy[oldUsername];
        deleteUserFromFirestore(oldUsername).catch(() => {});
      }
      copy[updatedUser.username] = updatedUser;
      pushUsersToServer(copy);
      return copy;
    });

    // 2. If staffKey is linked to a therapist schedule, update schedule meta immediately in real-time
    const targetStaffKey = updatedUser.staffKey || activeStaffKey;
    if (targetStaffKey && targetStaffKey !== 'ALL') {
      setSchedules((prev) => {
        const currentSched = prev[targetStaffKey];
        if (!currentSched) return prev;
        return {
          ...prev,
          [targetStaffKey]: {
            ...currentSched,
            title: scheduleUpdates?.title || updatedUser.name,
            department: scheduleUpdates?.department || updatedUser.dept || currentSched.department,
            shift: scheduleUpdates?.shift || currentSched.shift,
            branch: scheduleUpdates?.branch || updatedUser.branch || currentSched.branch,
          },
        };
      });
    }

    // 3. If currently logged in user was modified, update currentUser state
    if (currentUser && currentUser.username === oldUsername) {
      setCurrentUser(updatedUser);
    }

    triggerToast(`Profile for ${updatedUser.name} updated & synced in seconds!`);
  };

  const handleResetToDefaults = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'Reset to Default Clinic Data',
      message: 'Are you sure you want to reset all schedules and staff to defaults?',
      onConfirm: () => {
        setSchedules(INITIAL_SCHEDULE_DATA);
        setSelectedKey('MS SHAWANA');
        triggerToast('Reset to original sample data');
      },
    });
  };

  // CSV Exports
  const handleExportSingleCsv = () => {
    if (activeSchedule) {
      exportScheduleToCsv(activeSchedule);
      triggerToast('Schedule CSV exported');
    }
  };

  const handleExportAllCsv = () => {
    exportAllSchedulesToCsv(schedules);
    triggerToast('All schedules exported to CSV');
  };

  // Print Handlers
  const handlePrintIndividual = () => {
    setPrintModalMode('single');
    setIsPrintModalOpen(true);
  };

  const handlePrintAllStaff = () => {
    setPrintModalMode('all');
    setIsPrintModalOpen(true);
  };

  // Unauthenticated screen: Gateway branch selection / Parent Portal gateway, then login
  if (!currentUser) {
    if (!gatewayBranch) {
      return (
        <BranchGatewayScreen
          onSelectBranch={(b) => {
            setLoginMode('staff');
            setGatewayBranch(b);
          }}
          onSelectAdminCentral={() => {
            setLoginMode('staff');
            setGatewayBranch('johar');
          }}
          onSelectParentPortal={() => {
            setLoginMode('parent');
            setGatewayBranch('johar');
          }}
          theme={theme}
        />
      );
    }

    return (
      <LoginScreen
        users={users}
        onLoginSuccess={handleLoginSuccess}
        selectedBranch={gatewayBranch}
        initialMode={loginMode}
        onBackToBranchSelect={() => {
          setGatewayBranch(null);
          setLoginMode('staff');
        }}
        theme={theme}
      />
    );
  }

  // Strict RBAC Isolation: Logged-in Parent users ONLY ever see their own GRN Parent Portal
  if (currentUser.role === 'parent') {
    const myGrn = normalizeGrn(currentUser.grn || currentUser.username);
    const myProfile = clientProfiles[myGrn];
    const myReceipts = receipts.filter(
      (r) => normalizeGrn(r.grn || r.receiptNo) === myGrn
    );
    const myLiveSessions = buildClientLiveSchedule({
      grn: myGrn,
      studentName: currentUser.studentName || myProfile?.studentName,
      guardianName: currentUser.guardianName || myProfile?.guardianName,
      schedules,
      receipts: myReceipts,
      clientProfile: myProfile,
    });
    const myBranch = myProfile?.branch || normalizeBranchId(currentUser.branch);
    const myAnnouncements = announcements.filter(
      (a) => a.isActive && (a.branch === 'all' || a.branch === myBranch)
    );

    return (
      <ParentPortalView
        currentUser={currentUser}
        clientProfile={myProfile}
        liveSessions={myLiveSessions}
        receipts={myReceipts}
        announcements={myAnnouncements}
        theme={theme}
        onSelectTheme={setTheme}
        onChangePassword={handleParentChangeOwnPassword}
        onLogout={handleLogout}
        onShowToast={triggerToast}
      />
    );
  }

  // Active statistics
  const stats = activeSchedule
    ? getScheduleStats(activeSchedule)
    : { totalSlots: 0, bookedSlots: 0, openSlots: 0, breakSlots: 0, uniquePatients: 0 };

  // Theme-specific Background & Accents
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  const mainBg = isWarmLinen
    ? 'bg-[#fcfbf7] text-stone-900'
    : isLight
    ? 'bg-[#f8fafc] text-slate-900'
    : isObsidian
    ? 'bg-black text-neutral-100'
    : isEmerald
    ? 'bg-[#030e0b] text-emerald-50'
    : isSapphire
    ? 'bg-[#040817] text-indigo-50'
    : isAmethyst
    ? 'bg-[#0a0512] text-purple-50'
    : isNordic
    ? 'bg-[#0b121c] text-slate-100'
    : 'bg-[#060913] text-slate-100';

  const headerBorderColor = isWarmLinen
    ? 'border-[#e7e3d8]'
    : isLight
    ? 'border-slate-200'
    : isObsidian
    ? 'border-neutral-800'
    : isEmerald
    ? 'border-[#15463b]/70'
    : isSapphire
    ? 'border-indigo-950/80'
    : isAmethyst
    ? 'border-purple-950/80'
    : isNordic
    ? 'border-slate-800/80'
    : 'border-slate-800/80';

  return (
    <div className={`min-h-screen flex ${mainBg} antialiased selection:bg-cyan-500 selection:text-white`}>
      {/* Toast popup */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 animate-in fade-in slide-in-from-top duration-300">
          <div className="bg-emerald-600 text-white font-bold text-xs px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2 border border-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Sidebar Navigation */}
      <Sidebar
        currentUser={currentUser}
        allTherapists={branchFilteredTherapists}
        selectedKey={selectedKey}
        onSelectTherapist={(k) => setSelectedKey(k)}
        onOpenAddTherapist={() => setIsAddTherapistOpen(true)}
        onOpenManageUsers={() => setIsManageUsersOpen(true)}
        onOpenEditCurrentTherapist={handleOpenEditProfileForActiveTherapist}
        onOpenSettingsTab={(tab) => handleOpenSettings(tab)}
        onDeleteTherapist={handleDeleteTherapist}
        stats={stats}
        hideEmptyCells={hideEmptyCells}
        onToggleHideEmptyCells={(v) => setHideEmptyCells(v)}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onExportAllCsv={handleExportAllCsv}
        theme={theme}
        onSelectTheme={setTheme}
        activeTab={activePortalTab}
        onSelectTab={setActivePortalTab}
        activeBranch={activeBranch}
        onSelectBranch={handleSelectBranch}
        onOpenDualReceipt={() => setIsDualReceiptOpen(true)}
        waitlistCount={waitlist.filter((w) => w.status === 'waiting').length}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 p-3 sm:p-6 lg:p-8 pb-24 lg:pb-8 overflow-y-auto">
        {/* Top Header Bar */}
        <div
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 border-b ${headerBorderColor} pb-5 no-print`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`lg:hidden p-2.5 rounded-xl border shrink-0 ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-700'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              }`}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Active View Context Banner (Replaced duplicate tabs - sidebar is the single primary navigation) */}
            <div className="flex items-center gap-3">
              <div
                className={`p-2 sm:p-2.5 rounded-2xl flex items-center justify-center border shadow-xs shrink-0 ${
                  activePortalTab === 'erp'
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                    : activePortalTab === 'receipts'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : activePortalTab === 'schedules'
                    ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                    : activePortalTab === 'waitlist'
                    ? 'bg-teal-500/15 text-teal-400 border-teal-500/30'
                    : activePortalTab === 'attendance'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : activePortalTab === 'patient-attendance'
                    ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                    : activePortalTab === 'messages'
                    ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                    : 'bg-purple-500/15 text-purple-400 border-purple-500/30'
                }`}
              >
                {activePortalTab === 'erp' && <Wallet className="w-5 h-5 text-amber-400" />}
                {activePortalTab === 'receipts' && <FileText className="w-5 h-5 text-emerald-400" />}
                {activePortalTab === 'schedules' && <Calendar className="w-5 h-5" />}
                {activePortalTab === 'waitlist' && <Clock className="w-5 h-5" />}
                {activePortalTab === 'attendance' && <MapPin className="w-5 h-5" />}
                {activePortalTab === 'patient-attendance' && <Users className="w-5 h-5" />}
                {activePortalTab === 'messages' && <MessageSquare className="w-5 h-5" />}
                {activePortalTab === 'documents' && <UploadCloud className="w-5 h-5" />}
              </div>

              <div className="min-w-0">
                {/* Executive Breadcrumb Navigation */}
                <div className={`flex items-center gap-1.5 text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  <span
                    onClick={() => setActivePortalTab('schedules')}
                    className="hover:text-cyan-500 cursor-pointer transition-colors"
                  >
                    Therapy Hub
                  </span>
                  <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                  <span
                    className={`px-1.5 py-0.5 rounded font-bold text-[10px] uppercase tracking-wide border ${
                      activeBranch === 'johar'
                        ? isLight
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : activeBranch === 'pechs'
                        ? isLight
                          ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                          : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {activeBranch === 'johar' ? 'Johar Main' : activeBranch === 'pechs' ? 'PECHS Campus' : 'All Campuses'}
                  </span>
                  <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className={`font-bold capitalize truncate ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    {activePortalTab === 'erp' && 'Clinic Mini ERP'}
                    {activePortalTab === 'receipts' && 'Billing & Receipts'}
                    {activePortalTab === 'schedules' && 'Clinical Schedules'}
                    {activePortalTab === 'waitlist' && 'Session Waitlist'}
                    {activePortalTab === 'attendance' && 'Staff Attendance (Map View)'}
                    {activePortalTab === 'patient-attendance' && 'Patient Attendance'}
                    {activePortalTab === 'messages' && 'Team Consultation'}
                    {activePortalTab === 'documents' && 'Clinical Documents'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <h1 className={`text-xs sm:text-sm md:text-base font-black tracking-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {activePortalTab === 'erp' && 'Clinic Mini ERP & Financial System'}
                    {activePortalTab === 'receipts' && 'Patient Receipts & Billing Portal'}
                    {activePortalTab === 'schedules' && 'Clinical Master Schedules'}
                    {activePortalTab === 'waitlist' && 'Patient Session Waitlist & Triage'}
                    {activePortalTab === 'attendance' && 'Staff Attendance & Biometric Geofence'}
                    {activePortalTab === 'patient-attendance' && 'Patient Clinical Attendance Register'}
                    {activePortalTab === 'messages' && 'Live Staff Chat & Clinical Consultation'}
                    {activePortalTab === 'documents' && 'Clinical Documents & Files Hub'}
                  </h1>
                  <span
                    className={`hidden sm:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                      activePortalTab === 'erp'
                        ? isLight
                          ? 'bg-amber-100 text-amber-900 border-amber-300 font-black'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/30 font-black'
                        : activePortalTab === 'receipts'
                        ? isLight
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-300 font-black'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-black'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {activePortalTab === 'erp' && 'Admin Restricted'}
                    {activePortalTab === 'receipts' && 'Official 2-in-1 A4 Slip'}
                    {activePortalTab === 'schedules' && `${Object.keys(schedules).length} Rosters`}
                    {activePortalTab === 'waitlist' && `${waitlist.filter((w) => w.status === 'waiting').length} Waiting`}
                    {activePortalTab === 'attendance' && 'GPS 100m Active'}
                    {activePortalTab === 'patient-attendance' && 'Real-time'}
                    {activePortalTab === 'messages' && 'Instant Push'}
                    {activePortalTab === 'documents' && 'Direct to Admin'}
                  </span>
                </div>
                <p className={`text-[11px] hidden sm:block truncate ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {activePortalTab === 'erp' &&
                    'Patient Invoicing & Billing, Petty Cash Book, Therapy Inventory, and Monthly Staff Payroll'}
                  {activePortalTab === 'receipts' &&
                    'Official 2-in-1 dual receipt generator with auto-numbering, session timetables, multi-option printing & Excel export'}
                  {activePortalTab === 'schedules' &&
                    `${activeBranch === 'johar' ? 'Johar Branch (Main Branch)' : activeBranch === 'pechs' ? 'PECHS Branch Campus' : 'Consolidated Campuses'} • Real-time slot management & patient coordination`}
                  {activePortalTab === 'waitlist' && 'Drag-and-drop triage allocation into empty therapist schedule slots'}
                  {activePortalTab === 'attendance' && 'Biometric verify, check-in, half-day & early departure tracking'}
                  {activePortalTab === 'patient-attendance' && 'Session confirmation, therapy attendance records & logs'}
                  {activePortalTab === 'messages' && 'Instant clinical announcements, internal staff consultation & alerts'}
                  {activePortalTab === 'documents' && 'Central repository for reports, Excel sheets, assessments & media'}
                </p>
              </div>
            </div>

            {/* Middle Controls: Live Date Indicator + Offline-First Cloud Sync Status */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <div
                className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-700 shadow-2xs'
                    : 'bg-slate-900/80 border-slate-800 text-slate-300'
                }`}
                title="Current Clinical Date"
              >
                <CalendarDays className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                <span className="text-[11px] font-medium">
                  Today, {new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date())}
                </span>
              </div>

              {/* Real-Time Offline-First Sync Status Indicator + Manual Sync Now */}
              <div className="flex items-center gap-1.5">
                <div
                  id="cloudSyncStatusBadge"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    isManualSyncing || syncStatus === 'syncing'
                      ? isLight
                        ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                        : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                      : !isOnline || syncStatus === 'offline'
                      ? isLight
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                      : isLight
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                  }`}
                  title={syncStatusMsg}
                >
                  {isManualSyncing || syncStatus === 'syncing' ? (
                    <RefreshCw className="w-3.5 h-3.5 text-cyan-500 animate-spin shrink-0" />
                  ) : !isOnline || syncStatus === 'offline' ? (
                    <CloudOff className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  ) : (
                    <span className="inline-flex rounded-full h-2 w-2 bg-emerald-500 shrink-0" />
                  )}

                  <span className="text-[11px] tracking-tight whitespace-nowrap">
                    {isManualSyncing || syncStatus === 'syncing'
                      ? 'Syncing...'
                      : !isOnline || syncStatus === 'offline'
                      ? 'Offline Mode (Saving Locally)'
                      : 'Online (Synced)'}
                  </span>

                  {pendingQueueCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-black border ${
                        isLight
                          ? 'bg-amber-200 text-amber-900 border-amber-400'
                          : 'bg-amber-400/20 text-amber-200 border-amber-400/30'
                      }`}
                    >
                      {pendingQueueCount}
                    </span>
                  )}
                </div>

                {/* Manual Sync Now Button */}
                <button
                  type="button"
                  id="btnManualSyncNow"
                  disabled={isManualSyncing}
                  onClick={async () => {
                    if (!isOnlineNow()) {
                      setIsOnline(false);
                      setSyncStatus('offline');
                      triggerToast('Offline Mode — records saved locally & queued for auto-sync');
                      return;
                    }
                    setIsManualSyncing(true);
                    setSyncStatus('syncing');
                    try {
                      const res = await flushPendingSyncQueue();
                      const serverData = await fetchServerClinicData();
                      if (serverData) {
                        const pendingIds = getPendingRecordIdsSnapshot();
                        if (serverData.schedules) {
                          isSyncingRef.current = true;
                          setSchedules((prev) =>
                            mergeSchedulesPreservingPending(prev, serverData.schedules!, pendingIds)
                          );
                        }
                        if (serverData.patientAttendance) {
                          setPatientAttendanceRecords((prev) => {
                            const merged = mergePatientAttendanceRecords(
                              prev,
                              serverData.patientAttendance!,
                              pendingIds
                            );
                            saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, merged);
                            saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, merged).catch(() => {});
                            return merged;
                          });
                        }
                      }
                      setSyncStatus('connected');
                      if (res.synced > 0) {
                        triggerToast(`Synced ${res.synced} queued record${res.synced === 1 ? '' : 's'} to Cloud!`);
                      } else {
                        triggerToast('Cloud database is up to date (Online & Synced)');
                      }
                    } catch {
                      triggerToast('Sync retry deferred — pending items remain queued locally');
                    } finally {
                      setIsManualSyncing(false);
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border transition-all cursor-pointer active:scale-95 disabled:opacity-60 shrink-0 ${
                    pendingQueueCount > 0
                      ? 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-400/40 shadow-sm'
                      : isLight
                      ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                      : 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border-slate-700/80'
                  }`}
                  title="Synchronize pending offline queue & pull latest cloud records now"
                >
                  <RefreshCw className={`w-3 h-3 ${isManualSyncing ? 'animate-spin text-white' : 'text-cyan-400'}`} />
                  <span>Sync Now</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Header Controls: Streamlined Executive Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Executive User Profile Badge (Matching CareLogix User Pill) */}
            {currentUser && (
              <button
                type="button"
                onClick={() => handleOpenSettings('profile')}
                className={`hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left border transition-all cursor-pointer shadow-2xs ${
                  isLight
                    ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                    : 'bg-slate-900/90 hover:bg-slate-800 border-slate-800 text-slate-200'
                }`}
                title="Click to view and edit profile"
              >
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center text-white text-[11px] font-black shadow-xs shrink-0">
                  {(currentUser.name || currentUser.username || 'ZA').slice(0, 2).toUpperCase()}
                </div>
                <div className="leading-tight min-w-0 max-w-[120px] xl:max-w-[160px]">
                  <p className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                    {currentUser.name || currentUser.username}
                  </p>
                  <p className="text-[10px] text-cyan-500 font-semibold capitalize truncate">
                    {currentUser.role === 'admin' ? 'Lead Admin' : currentUser.role === 'management' ? 'Management' : 'Clinical Specialist'}
                  </p>
                </div>
              </button>
            )}

            {/* Executive Theme & Appearance Button */}
            <button
              type="button"
              onClick={() => handleOpenSettings('theme')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-2xs border ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                  : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/80 text-slate-200'
              }`}
              title="Theme Studio: Customize clinical theme in Settings"
            >
              <Palette className="w-3.5 h-3.5 text-cyan-500" />
              <span className={`hidden md:inline text-[11px] font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Theme:</span>
              <span className="text-[11px] font-bold capitalize">
                {theme === 'clinical-light' ? 'Hospital Light' : theme === 'warm-linen' ? 'Warm Linen' : theme === 'obsidian' ? 'Obsidian' : theme}
              </span>
            </button>

            {/* Universal Settings & Profile Button (Accessible from any tab) */}
            <button
              type="button"
              onClick={() => handleOpenSettings('profile')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs shrink-0 border ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:text-cyan-700 hover:bg-slate-50'
                  : 'bg-slate-900/90 border-slate-700/80 hover:border-cyan-500/60 hover:bg-slate-800 text-slate-200 hover:text-cyan-300'
              }`}
              title="Portal Settings & Profile (Configure Profile, Custom Department, Theme, Shift Timings, Security)"
            >
              <Settings className="w-3.5 h-3.5 text-cyan-500" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            {/* Prominent Log Out Button (Always visible on mobile & desktop in top header) */}
            <button
              type="button"
              id="btnHeaderLogout"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white shadow-md shadow-rose-950/40 border border-rose-400/40 active:scale-95 shrink-0"
              title="Log Out Session & Return to Branch Selection"
            >
              <LogOut className="w-4 h-4 text-white" />
              <span>Log Out</span>
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* MAIN WINDOW SCREEN: DUAL CAMPUS BRANCH SWITCHER & STATUS BAR */}
        {/* Johar Branch (Main Branch & Head Office) vs PECHS Branch Campus */}
        {/* ========================================================================= */}
        {/* ========================================================================= */}
        {/* EXECUTIVE CONTEXT BAR: CAMPUS FACILITY & MODULE CONTROLS */}
        {/* Johar Branch (Main Branch & Head Office) vs PECHS Branch Campus */}
        {/* ========================================================================= */}
        <div
          className={`mb-6 p-4 rounded-3xl border shadow-sm flex flex-col gap-4 no-print transition-all ${
            isWarmLinen
              ? 'bg-[#f4f1ea] border-[#e2ddd1] text-stone-900'
              : isLight
              ? 'bg-white border-slate-200 text-slate-800'
              : isObsidian
              ? 'bg-neutral-900/90 border-neutral-800 text-white'
              : isEmerald
              ? 'bg-[#08231d]/80 border-[#15463b] text-emerald-50'
              : isSapphire
              ? 'bg-[#0a1435]/80 border-indigo-950 text-white'
              : isAmethyst
              ? 'bg-[#150b26]/80 border-purple-950 text-white'
              : isNordic
              ? 'bg-[#152133]/80 border-slate-700 text-slate-100'
              : 'bg-slate-900/80 border-slate-800 text-white'
          }`}
        >
          {/* Row 1: Facility Details on Left + Branch Selector on Right */}
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={`p-3 rounded-2xl border flex items-center justify-center shrink-0 shadow-sm ${
                  activeBranch === 'johar'
                    ? 'bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border-amber-500/40 text-amber-300'
                    : activeBranch === 'pechs'
                    ? 'bg-gradient-to-br from-cyan-500/20 to-blue-500/20 border-cyan-500/40 text-cyan-300'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300'
                }`}
              >
                {activeBranch === 'johar' ? (
                  <Star className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400 fill-amber-400/30" />
                ) : activeBranch === 'pechs' ? (
                  <Building2 className="w-5 h-5 sm:w-6 sm:h-6 text-cyan-400" />
                ) : (
                  <Layers className="w-5 h-5 sm:w-6 sm:h-6 text-slate-300" />
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base md:text-lg font-black tracking-tight">
                    {activeBranch === 'johar'
                      ? 'Johar Branch (Main Branch & Head Office)'
                      : activeBranch === 'pechs'
                      ? 'PECHS Branch Campus'
                      : 'All Branches (Network View)'}
                  </h3>

                  {activeBranch === 'johar' && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border flex items-center gap-1 shadow-xs ${
                        isLight
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      <span>Head Office</span>
                    </span>
                  )}

                  {activeBranch === 'pechs' && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border flex items-center gap-1 shadow-xs ${
                        isLight
                          ? 'bg-cyan-100 text-cyan-900 border-cyan-300'
                          : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      }`}
                    >
                      <Building className="w-3 h-3 text-cyan-500" />
                      <span>Branch Campus</span>
                    </span>
                  )}
                </div>

                <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="text-[11px]">
                      {activeBranch === 'johar'
                        ? 'Block 13, Gulistan-e-Johar, Karachi'
                        : activeBranch === 'pechs'
                        ? 'Block 2, PECHS, Karachi'
                        : 'Gulistan-e-Johar & PECHS Campuses'}
                    </span>
                  </span>
                  <span className="hidden sm:inline opacity-40">•</span>
                  <span className="font-mono tabular-nums text-[11px] text-cyan-600 font-semibold">
                    {branchFilteredTherapists.length} Specialists Assigned
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Branch Selector */}
            {isZohaibAdmin(currentUser) ? (
              <div
                className={`flex items-center gap-1.5 p-1.5 rounded-2xl border shadow-inner shrink-0 self-start md:self-center ${
                  isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/25 border-slate-800/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectBranch('johar')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeBranch === 'johar'
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md font-black'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                  title="Switch to Johar Branch (Main Branch & Head Office)"
                >
                  <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                  <span>Johar Branch</span>
                  <span className="text-[9px] px-1 py-0.5 rounded font-mono font-black bg-amber-400/25 text-amber-100 border border-amber-300/30">
                    MAIN
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectBranch('pechs')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeBranch === 'pechs'
                      ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md font-black'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                  title="Switch to PECHS Branch Campus"
                >
                  <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>PECHS Branch</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectBranch('all')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    activeBranch === 'all'
                      ? 'bg-slate-700 text-white shadow-md'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-white'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                  title="Consolidated view of both branches (Lead Admin Zohaib Only)"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Both</span>
                </button>
              </div>
            ) : (
              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl border shrink-0 self-start md:self-center ${
                  isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/25 border-slate-800/80'
                }`}
              >
                <Building2 className="w-4 h-4 text-cyan-500" />
                <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                  {activeBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch Campus'}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                    isLight
                      ? 'bg-white text-slate-600 border-slate-300'
                      : 'bg-slate-800 text-slate-400 border-slate-700/60'
                  }`}
                >
                  <Lock className="w-2.5 h-2.5 text-slate-400" />
                  Assigned Facility
                </span>
              </div>
            )}
          </div>

          {/* Row 2: Module-Specific Action Toolbar */}
          {activePortalTab === 'schedules' && (
            <div className={`flex flex-wrap items-center justify-between gap-3 pt-3 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
              {/* Left: View Mode Toggle (Grid vs Trends vs Split) */}
              <div
                className={`p-1 rounded-xl flex items-center shrink-0 border ${
                  isLight ? 'bg-slate-100 border-slate-300' : 'bg-black/30 border-slate-800'
                }`}
                title="Switch between Timetable Slot Grid, Recharts Capacity Analytics, or Split View"
              >
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('matrix')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    scheduleViewMode === 'matrix'
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="View Timetable Slot Grid"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Timetable Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('analytics')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    scheduleViewMode === 'analytics'
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="View Recharts Session Trends & Capacity Usage Dashboard"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Trends & Analytics</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('both')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    scheduleViewMode === 'both'
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="View Both Analytics Dashboard and Timetable Grid"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Split</span>
                </button>
              </div>

              {/* Right: Print, Export, and Management Tools */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Manage Accounts (Admin Only) */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsManageUsersOpen(true)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs border ${
                      isLight
                        ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                        : 'bg-indigo-950/60 hover:bg-indigo-900/60 border-indigo-500/40 text-indigo-300'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Staff Accounts</span>
                  </button>
                )}

                {/* Print Individual Schedule Button */}
                <button
                  type="button"
                  id="btnPrintScheduleHeader"
                  onClick={handlePrintIndividual}
                  className="text-white px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-md cursor-pointer bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 shadow-cyan-950/40 border border-cyan-400/30"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Schedule</span>
                </button>

                {/* Print All Staff (Admin Only) */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handlePrintAllStaff}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs border ${
                      isLight
                        ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-200'
                    }`}
                  >
                    <Files className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="hidden sm:inline">Print All Staff</span>
                  </button>
                )}

                {/* Export CSV */}
                <button
                  type="button"
                  onClick={handleExportSingleCsv}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
                    isLight
                      ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-200'
                  }`}
                  title="Export this schedule to CSV"
                >
                  <Download className="w-3.5 h-3.5 opacity-70" />
                  <span>Export CSV</span>
                </button>

                {/* Reset to initial data */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleResetToDefaults}
                    title="Reset sample schedule data"
                    className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                      isLight
                        ? 'border-slate-300 text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                        : 'border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Dynamic View: Mini ERP OR Receipts & Billing OR Staff Attendance OR Patient Attendance OR Live Messages OR Documents OR Schedules Table */}
        {activePortalTab === 'erp' ? (
          <MiniErpPortal
            currentUser={currentUser}
            activeBranch={activeBranch}
            theme={theme}
            onRequestConfirm={(title, msg, onConfirm) =>
              setConfirmDialog({
                isOpen: true,
                title,
                message: msg,
                onConfirm,
              })
            }
            onShowToast={triggerToast}
          />
        ) : activePortalTab === 'receipts' ? (
          <ReceiptsBillingPortal
            theme={theme}
            activeBranch={activeBranch}
            onShowToast={triggerToast}
            onRequestConfirm={(title, msg, onConfirm) =>
              setConfirmDialog({
                isOpen: true,
                title,
                message: msg,
                onConfirm,
              })
            }
            availableTherapists={availableTherapistsList}
            knownPatients={knownPatientNames}
            receipts={receipts}
            clientProfiles={clientProfiles}
            users={users}
            schedules={schedules}
            announcements={announcements}
            currentUser={currentUser}
            onIssueReceipt={handleIssueReceiptWithParentAutomation}
            onDeleteReceipt={handleDeleteReceipt}
            onResetParentPassword={handleResetParentPassword}
            onSaveAnnouncement={handleSaveAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
          />
        ) : activePortalTab === 'attendance' ? (
          <AttendancePortal
            currentUser={currentUser}
            users={users}
            onAddUser={handleAddUser}
            onDeleteUser={handleDeleteUser}
            theme={theme}
            activeBranch={activeBranch}
            onLogout={handleLogout}
            onRequestConfirm={(title, msg, onConfirm) =>
              setConfirmDialog({
                isOpen: true,
                title,
                message: msg,
                onConfirm,
              })
            }
            onShowToast={triggerToast}
          />
        ) : activePortalTab === 'patient-attendance' ? (
          <PatientAttendancePortal
            currentUser={currentUser}
            schedules={branchFilteredSchedules}
            theme={theme}
            records={patientAttendanceRecords}
            onUpdateRecords={handleUpdatePatientAttendanceRecords}
            onShowToast={triggerToast}
          />
        ) : activePortalTab === 'waitlist' ? (
          <WaitlistPortal
            currentUser={currentUser}
            theme={theme}
            waitlist={waitlist}
            schedules={branchFilteredSchedules}
            onUpdateWaitlist={handleUpdateWaitlist}
            onUpdateSchedules={(next, audit, toast) => {
              const dayKeys: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
              // Collect any newly scheduled students across changed slots so Parent Portal accounts + dayGrns auto-sync
              const linkRequests: Array<{
                studentName: string;
                branchHint?: string;
                guardianName?: string;
                contactNumber?: string;
              }> = [];

              Object.keys(next).forEach((tKey) => {
                const prevTherapist = schedules[tKey];
                const nextTherapist = next[tKey];
                if (!nextTherapist) return;
                nextTherapist.slots.forEach((slot) => {
                  const prevSlot = prevTherapist?.slots.find((s) => s.id === slot.id);
                  if ((!prevSlot || prevSlot !== slot) && !slot.isBreak) {
                    dayKeys.forEach((d) => {
                      const name = (slot[d] || '').trim();
                      if (!isNonPatientCellLabel(name)) {
                        const wlMatch = waitlist.find(
                          (w) => w.patientName?.trim().toLowerCase() === name.toLowerCase()
                        );
                        linkRequests.push({
                          studentName: name,
                          branchHint: nextTherapist.branch,
                          guardianName: wlMatch?.guardianName,
                          contactNumber: wlMatch?.contactNumber,
                        });
                      }
                    });
                  }
                });
              });

              const linkedMap =
                linkRequests.length > 0 ? ensureParentAccountsForScheduledPatients(linkRequests) : new Map();

              const enrichedNext: ScheduleMap = {};
              (Object.entries(next) as [string, TherapistSchedule][]).forEach(([tKey, nextTherapist]) => {
                if (!nextTherapist) return;
                enrichedNext[tKey] = {
                  ...nextTherapist,
                  slots: nextTherapist.slots.map((slot) => {
                    if (slot.isBreak) return slot;
                    const nextDayGrns: Partial<Record<DayKey, string>> = { ...(slot.dayGrns || {}) };
                    let changedGrn = false;
                    dayKeys.forEach((d) => {
                      const val = (slot[d] || '').trim();
                      if (!isNonPatientCellLabel(val)) {
                        const info = linkedMap.get(val.toLowerCase());
                        if (info && nextDayGrns[d] !== info.grn) {
                          nextDayGrns[d] = info.grn;
                          changedGrn = true;
                        }
                      } else if (nextDayGrns[d]) {
                        delete nextDayGrns[d];
                        changedGrn = true;
                      }
                    });
                    return changedGrn ? { ...slot, dayGrns: nextDayGrns } : slot;
                  }),
                };
              });

              const mergedSnapshot: ScheduleMap = { ...schedules, ...enrichedNext };
              let queuedAny = false;
              Object.keys(enrichedNext).forEach((tKey) => {
                const prevTherapist = schedules[tKey];
                const nextTherapist = enrichedNext[tKey];
                if (!nextTherapist) return;
                nextTherapist.slots.forEach((slot) => {
                  const prevSlot = prevTherapist?.slots.find((s) => s.id === slot.id);
                  if (!prevSlot || prevSlot !== slot) {
                    queuedAny = true;
                    commitSlotMutation('update', tKey, slot.id, nextTherapist, slot);
                  }
                });
              });
              if (!queuedAny) {
                isSyncingRef.current = true;
                setSchedules(mergedSnapshot);
                saveToStorage(STORAGE_KEY_SCHEDULES, mergedSnapshot);
                saveOfflineCollection(OFFLINE_COLLECTION_KEYS.SCHEDULES, mergedSnapshot).catch(() => {});
              }
              if (audit && isOnlineNow()) {
                pushSchedulesToServer(mergedSnapshot, audit, currentUser?.name);
              }
              if (toast) {
                triggerToast(toast);
              } else if (linkedMap.size > 0) {
                triggerToast('Session assigned & automatically synced to Parent Portal!');
              }
            }}
            onShowToast={triggerToast}
            onNavigateToSchedule={(key) => {
              setSelectedKey(key);
              setActivePortalTab('schedules');
            }}
          />
        ) : activePortalTab === 'messages' ? (
          <LiveMessagesPortal
            currentUser={currentUser}
            users={users}
            theme={theme}
            onShowToast={triggerToast}
          />
        ) : activePortalTab === 'documents' ? (
          <DocumentsHubPortal
            currentUser={currentUser}
            users={users}
            theme={theme}
            onShowToast={triggerToast}
          />
        ) : (
          <>
            {/* Therapist Schedule Header Banner */}
            {activeSchedule && (
              <div
                className={`p-4 sm:p-5 rounded-3xl border mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl ${
                  isLight
                    ? 'bg-white border-slate-200'
                    : isEmerald
                    ? 'bg-[#08231d]/90 border-[#15463b]'
                    : isSapphire
                    ? 'bg-[#0a1435]/90 border-indigo-950/80'
                    : isAmethyst
                    ? 'bg-[#150b26]/90 border-purple-950/80'
                    : isNordic
                    ? 'bg-[#152133]/90 border-slate-700/60'
                    : 'bg-slate-900/90 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="p-1 rounded-2xl bg-white shadow-md border border-slate-200/90 flex items-center justify-center shrink-0">
                    <img
                      src="/Therapy-Hub---app/therapy-hub-logo.jpg"
                      alt="Therapy Hub"
                      referrerPolicy="no-referrer"
                      className="h-12 w-auto object-contain rounded-xl"
                    />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={`text-xl font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>{activeSchedule.title}</h2>
                      {activeSchedule.department && (
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                            isLight
                              ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                              : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25'
                          }`}
                        >
                          {activeSchedule.department}
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                          isLight
                            ? 'bg-slate-100 text-slate-700 border-slate-300'
                            : 'bg-slate-800 text-slate-300 border-slate-700/80'
                        }`}
                      >
                        <Building2 className="w-3 h-3 text-cyan-500" />
                        {activeSchedule.branch || (activeBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch')}
                      </span>
                    </div>
                    <p className={`text-xs mt-0.5 font-medium flex items-center gap-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      <span>Clinical Schedule & Session Roster</span>
                      <span className="w-1 h-1 rounded-full bg-slate-400" />
                      <span className="text-cyan-500 font-mono font-bold">Shift: {activeSchedule.shift}</span>
                    </p>
                  </div>
                </div>

                <div className="text-right flex items-center gap-2 sm:flex-col sm:items-end w-full sm:w-auto justify-between">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={handleOpenEditProfileForActiveTherapist}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer shadow-sm active:scale-95 mb-1 ${
                        isLight
                          ? 'border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800'
                          : 'border-indigo-500/40 bg-indigo-950/40 hover:bg-indigo-900/60 text-indigo-300'
                      }`}
                      title="Edit Therapist Profile, Department & Shift"
                    >
                      <UserCog className="w-3.5 h-3.5 text-cyan-500" />
                      <span>Edit Profile</span>
                    </button>
                  )}
                  <div
                    onClick={() => setScheduleViewMode(scheduleViewMode === 'analytics' ? 'matrix' : 'analytics')}
                    className="cursor-pointer text-right flex items-center gap-2 sm:flex-col sm:items-end w-full sm:w-auto justify-between group"
                    title="Click to toggle Recharts session booking trends and capacity dashboard"
                  >
                    <span className={`text-[11px] uppercase tracking-wider font-bold flex items-center gap-1 group-hover:text-cyan-500 transition-colors ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      <span>Capacity Status</span>
                      <TrendingUp className="w-3 h-3 text-cyan-500 opacity-70 group-hover:opacity-100" />
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums font-bold px-2.5 py-1 rounded-xl border transition-all flex items-center gap-1.5 ${
                        isLight
                          ? 'text-emerald-800 bg-emerald-50 border-emerald-300 group-hover:border-cyan-500 group-hover:text-cyan-800'
                          : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20 group-hover:border-cyan-500/50 group-hover:text-cyan-300'
                      }`}
                    >
                      <span>{stats.bookedSlots} / {Math.max(0, stats.totalSlots - stats.breakSlots)} Slots Booked ({stats.openSlots} Open)</span>
                      <ArrowUpRight className="w-3 h-3 text-cyan-500" />
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Recharts Session Booking Trends & Capacity Usage Dashboard */}
            {(scheduleViewMode === 'analytics' || scheduleViewMode === 'both') && (
              <div className={printMode === 'all' ? 'no-print' : 'no-print'}>
                <ScheduleAnalyticsDashboard
                  schedules={schedules}
                  selectedTherapistKey={selectedKey}
                  onSelectTherapist={(key) => {
                    setSelectedKey(key);
                  }}
                  theme={theme}
                  activeBranch={activeBranch}
                />
              </div>
            )}

            {/* Schedule Table Component */}
            {(scheduleViewMode === 'matrix' || scheduleViewMode === 'both') && (
              <>
                {activeSchedule ? (
                  <div className={printMode === 'all' ? 'no-print' : ''}>
                    <ScheduleTable
                      schedule={activeSchedule}
                      isAdmin={isAdmin}
                      hideEmptyCells={hideEmptyCells}
                      onUpdateSlotTime={handleUpdateSlotTime}
                      onUpdateSlotDayTime={handleUpdateSlotDayTime}
                      onUpdateSlotCell={handleUpdateSlotCell}
                      onToggleBreak={handleToggleBreak}
                      onDeleteSlot={handleDeleteSlot}
                      onUpdateShift={handleUpdateShift}
                      onOpenAddSlotModal={() => setIsAddSlotOpen(true)}
                      onAddSlot={handleAddSlot}
                      onAddSlotForDay={handleAddSlotForDay}
                      onToggleSlotOffStatus={handleToggleSlotOffStatus}
                      onOpenEditProfile={handleOpenEditProfileForActiveTherapist}
                      clientProfiles={clientProfiles}
                      users={users}
                      receipts={receipts}
                      onShowToast={triggerToast}
                      theme={theme}
                    />
                  </div>
                ) : (
                  <div
                    className={`p-12 text-center rounded-3xl border ${
                      isLight
                        ? 'border-slate-200 bg-white text-slate-600'
                        : 'border-slate-800 bg-slate-900/60 text-slate-400'
                    }`}
                  >
                    <Clock className="w-12 h-12 mx-auto mb-3 opacity-40 text-slate-500" />
                    <h3 className="text-base font-bold mb-1">No Schedule Selected</h3>
                    <p className="text-xs">
                      Please select a therapist from the sidebar roster or create a new profile.
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* Dedicated Pure-Print View for All Staff */}
        {printMode === 'all' && (
          <PrintAllStaffView schedules={schedules} hideEmptyCells={hideEmptyCells} printMode={printMode} />
        )}
      </main>

      {/* Admin Add Therapist Modal */}
      {isPrivileged && (
        <AddTherapistModal
          isOpen={isAddTherapistOpen}
          onClose={() => setIsAddTherapistOpen(false)}
          onAdd={handleAddTherapist}
          theme={theme}
        />
      )}

      {/* Admin Add Slot Modal */}
      {isPrivileged && (
        <AddSlotModal
          isOpen={isAddSlotOpen}
          onClose={() => setIsAddSlotOpen(false)}
          onAddSlot={handleAddSlot}
          lastSlotTime={activeSchedule?.slots[activeSchedule.slots.length - 1]?.time || ''}
          theme={theme}
        />
      )}

      {/* Admin User Accounts Management Modal */}
      {currentUser && (
        <ManageUsersModal
          isOpen={isManageUsersOpen}
          onClose={() => setIsManageUsersOpen(false)}
          currentUser={currentUser}
          users={users}
          onAddUser={handleAddUser}
          onUpdatePassword={handleUpdatePassword}
          onDeleteUser={handleDeleteUser}
          onOpenEditProfile={handleOpenEditProfileForUser}
          onUpdatePermissions={handleUpdateUserPermissions}
          schedules={schedules}
          onDeleteTherapist={handleDeleteTherapist}
          theme={theme}
        />
      )}

      {/* Full Profile & Account Editor Modal (Central Settings & Accounts Hub) */}
      {isEditProfileOpen && (
        <EditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => {
            setIsEditProfileOpen(false);
            setEditingProfileUser(null);
          }}
          user={editingProfileUser}
          currentUser={currentUser || undefined}
          schedule={activeSchedule}
          existingUsers={users}
          onSave={handleSaveUserProfile}
          theme={theme}
          onSelectTheme={setTheme}
          initialTab={settingsInitialTab}
          onOpenManageUsers={() => setIsManageUsersOpen(true)}
          onUpdatePassword={handleUpdatePassword}
          onDeleteUser={handleDeleteUser}
          onAddUser={handleAddUser}
        />
      )}

      {/* Official Clinical Print & Export Center */}
      <ClinicalPrintModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        activeSchedule={activeSchedule}
        schedules={schedules}
        isAdmin={isAdmin}
        hideEmptyCells={hideEmptyCells}
        onToggleHideEmptyCells={setHideEmptyCells}
        initialMode={printModalMode}
        theme={theme}
      />

      {/* Official Dual Receipt Modal (2-in-1 A4 Slip - Office & Client Copy) - Strictly Main Admin */}
      {isAdmin && (
        <DualReceiptModal
          isOpen={isDualReceiptOpen}
          onClose={() => setIsDualReceiptOpen(false)}
          onIssueReceipt={handleIssueReceiptWithParentAutomation}
          users={users}
          schedules={schedules}
          receipts={receipts}
          activeBranch={activeBranch}
          onShowToast={triggerToast}
          theme={theme}
        />
      )}

      {/* Custom Non-Blocking Confirmation Dialog */}
      <ConfirmDialog
        state={confirmDialog}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        theme={theme}
      />

      {/* Modern Thumb-Friendly Mobile Bottom Navigation Bar (Visible on phones & small screens) */}
      {currentUser && (
        <MobileBottomNav
          activeTab={activePortalTab}
          onSelectTab={setActivePortalTab}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onLogout={handleLogout}
          currentUser={currentUser}
          theme={theme}
          waitlistCount={waitlist.filter((w) => w.status === 'waiting').length}
        />
      )}
    </div>
  );
}
