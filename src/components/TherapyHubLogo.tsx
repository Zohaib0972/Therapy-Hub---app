import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Menu,
  Printer,
  Download,
  CheckCircle2,
  Calendar,
  BarChart3,
  LogOut,
  CalendarDays,
  RefreshCw,
} from 'lucide-react';
import {
  UserAccount,
  UserPermissions,
  ScheduleMap,
  TherapistSchedule,
  ScheduleSlot,
  PortalTheme,
  ActivePortalTab,
  PatientAttendanceRecord,
  AuditLogEntry,
  WaitlistEntry,
  BranchId,
  DualReceiptRecord,
  ClientProfile,
  ClinicAnnouncement,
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
  pushAnnouncementsToServer,
  syncPatientAttendanceMutation,
  syncSlotScheduleMutation,
  fetchServerClinicData,
} from './utils/realtimeSync';
import * as realtimeSyncModule from './utils/realtimeSync';
import { deleteScheduleFromFirestore, deleteUserFromFirestore } from './firebase';
import {
  STORAGE_KEY_RECEIPTS,
  STORAGE_KEY_CLIENT_PROFILES,
  STORAGE_KEY_ANNOUNCEMENTS,
  normalizeGrn,
  generateNextGrn,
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

const pushReceiptsSafe = (
  nextReceipts: DualReceiptRecord[],
  nextProfiles: Record<string, ClientProfile>,
  modifiedBy?: string,
  deletedReceiptId?: string
) => {
  const fn = (realtimeSyncModule as unknown as {
    pushReceiptsToServer?: (
      r: DualReceiptRecord[],
      p: Record<string, ClientProfile>,
      by?: string,
      deletedId?: string
    ) => Promise<void> | void;
  }).pushReceiptsToServer;
  if (typeof fn === 'function') {
    Promise.resolve(fn(nextReceipts, nextProfiles, modifiedBy, deletedReceiptId)).catch(() => {});
  }
};

const THEME_CLASSES: Record<string, string> = {
  'clinical-light': 'bg-[#f8fafc] text-slate-900',
  'warm-linen': 'bg-[#fcfbf7] text-stone-900',
  obsidian: 'bg-black text-neutral-100',
  emerald: 'bg-[#030e0b] text-emerald-50',
  sapphire: 'bg-[#040817] text-indigo-50',
  amethyst: 'bg-[#0a0512] text-purple-50',
  nordic: 'bg-[#0b121c] text-slate-100',
  executive: 'bg-[#060913] text-slate-100',
};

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
];

const buildProfilesFromReceipts = (list: DualReceiptRecord[]): Record<string, ClientProfile> => {
  const map: Record<string, ClientProfile> = {};
  list.forEach((r) => {
    const grn = normalizeGrn(r.grn || r.receiptNo);
    if (!grn) return;
    const branch: 'johar' | 'pechs' =
      r.branchId || (r.branchSubtitle?.toLowerCase().includes('johar') ? 'johar' : 'pechs');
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
];

export default function App() {
  const STORAGE_KEY_DELETED_USERS = 'therapy_hub_deleted_users_v1';
  const STORAGE_KEY_DELETED_THERAPISTS = 'therapy_hub_deleted_therapists_v1';
  const STORAGE_KEY_PATIENT_ATTENDANCE = 'therapy_hub_patient_attendance_v1';

  const [, setDeletedTherapistKeys] = useState<string[]>(() =>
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

    return merged;
  });

  const usersRef = useRef(users);
  usersRef.current = users;

  const staleParentScheduleKeysRef = useRef<string[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const skipNextSchedulePushRef = useRef<boolean>(false);
  const skipNextUserPushRef = useRef<boolean>(false);

  const [schedules, setSchedules] = useState<ScheduleMap>(() => {
    const raw = loadFromStorage<Record<string, unknown>>(STORAGE_KEY_SCHEDULES, INITIAL_SCHEDULE_DATA);
    const cleaned = sanitizeSchedules(raw);
    const deleted = loadFromStorage<string[]>(STORAGE_KEY_DELETED_THERAPISTS, []);
    const deletedSet = new Set(deleted.map((d) => d.toLowerCase().trim()));
    const safe: ScheduleMap = {};
    for (const [k, s] of Object.entries(cleaned || {})) {
      if (!deletedSet.has(k.toLowerCase().trim())) safe[k] = s;
    }
    const base = Object.keys(safe).length > 0 ? safe : cleaned || INITIAL_SCHEDULE_DATA;
    const storedUsers = loadFromStorage<Record<string, UserAccount>>(STORAGE_KEY_USERS, INITIAL_USERS);
    const allKnownUsers = { ...INITIAL_USERS, ...(storedUsers || {}) };

    const staleKeys: string[] = [];
    for (const [rk, rv] of Object.entries(raw || {})) {
      if (rv && typeof rv === 'object' && isParentScheduleEntry(rk, rv as TherapistSchedule, allKnownUsers)) {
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
        raw.avatarInitials || (safeName.trim() ? safeName.trim().charAt(0).toUpperCase() : 'U'),
    };
  });

  const [theme, setTheme] = useState<PortalTheme>(() =>
    loadFromStorage<PortalTheme>('therapy_hub_theme_v1', 'executive')
  );
  const [activePortalTab, setActivePortalTab] = useState<ActivePortalTab>('schedules');
  const [patientAttendanceRecords, setPatientAttendanceRecords] = useState<
    Record<string, PatientAttendanceRecord>
  >(() => loadFromStorage<Record<string, PatientAttendanceRecord>>(STORAGE_KEY_PATIENT_ATTENDANCE, {}));

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const triggerToast = (msg: string = 'Saved Successfully') => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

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
        : Object.values(nextRecords).filter((r) => r.syncStatus === 'pending');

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

  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>(() =>
    loadFromStorage<WaitlistEntry[]>(STORAGE_KEY_WAITLIST, DEFAULT_WAITLIST)
  );

  const handleUpdateWaitlist = (nextWaitlist: WaitlistEntry[], auditEntry?: AuditLogEntry, toastMsg?: string) => {
    setWaitlist(nextWaitlist);
    saveToStorage(STORAGE_KEY_WAITLIST, nextWaitlist);
    pushWaitlistToServer(nextWaitlist, auditEntry, currentUser?.name);
    if (toastMsg) triggerToast(toastMsg);
  };

  const [receipts, setReceipts] = useState<DualReceiptRecord[]>(() => {
    const raw = loadFromStorage<DualReceiptRecord[]>(STORAGE_KEY_RECEIPTS, DEFAULT_RECEIPTS_SEED);
    return migrateReceiptsToGrn(raw?.length ? raw : DEFAULT_RECEIPTS_SEED);
  });

  const [clientProfiles, setClientProfiles] = useState<Record<string, ClientProfile>>(() => {
    const stored = loadFromStorage<Record<string, ClientProfile>>(STORAGE_KEY_CLIENT_PROFILES, {});
    return { ...buildProfilesFromReceipts(DEFAULT_RECEIPTS_SEED), ...(stored || {}) };
  });

  const [announcements, setAnnouncements] = useState<ClinicAnnouncement[]>(() =>
    loadFromStorage<ClinicAnnouncement[]>(STORAGE_KEY_ANNOUNCEMENTS, DEFAULT_ANNOUNCEMENTS_SEED)
  );

  const [activeBranch, setActiveBranch] = useState<BranchId>(() =>
    loadFromStorage<BranchId>('therapy_hub_active_branch_v1', 'johar')
  );
  const [gatewayBranch, setGatewayBranch] = useState<'johar' | 'pechs' | null>(null);
  const [loginMode, setLoginMode] = useState<'staff' | 'parent'>('staff');
  const [selectedKey, setSelectedKey] = useState<string>('MS SHAWANA');
  const [hideEmptyCells, setHideEmptyCells] = useState<boolean>(true);

  const [isAddTherapistOpen, setIsAddTherapistOpen] = useState(false);
  const [isAddSlotOpen, setIsAddSlotOpen] = useState(false);
  const [isManageUsersOpen, setIsManageUsersOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<
    'profile' | 'theme' | 'shifts' | 'security' | 'accounts'
  >('profile');
  const [editingProfileUser, setEditingProfileUser] = useState<UserAccount | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printModalMode, setPrintModalMode] = useState<'single' | 'all'>('single');
  const [isDualReceiptOpen, setIsDualReceiptOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [printMode, setPrintMode] = useState<'single' | 'all'>('single');
  const [scheduleViewMode, setScheduleViewMode] = useState<'matrix' | 'analytics' | 'both'>('matrix');

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const [, setIsOnline] = useState<boolean>(() => isOnlineNow());
  const [, setSyncStatus] = useState<SyncStatus>(() => (isOnlineNow() ? 'connected' : 'offline'));
  const [syncStatusMsg, setSyncStatusMsg] = useState<string>(() =>
    isOnlineNow() ? 'Online (Synced)' : 'Offline Mode (Saving Locally)'
  );
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);
  const [isManualSyncing, setIsManualSyncing] = useState<boolean>(false);

  useEffect(() => {
    const onAfterPrint = () => setPrintMode('single');
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  useEffect(() => {
    staleParentScheduleKeysRef.current.forEach((badKey) => {
      deleteScheduleFromFirestore(badKey).catch(() => {});
    });
    staleParentScheduleKeysRef.current = [];

    fetchServerClinicData().then((serverData) => {
      if (!serverData) return;
      const currentDeleted = loadFromStorage<string[]>(STORAGE_KEY_DELETED_USERS, []);
      const delSet = new Set(currentDeleted.map((d) => d.toLowerCase().trim()));
      let safeUsers = usersRef.current;

      if (serverData.users) {
        const cleanedU = sanitizeUsers(serverData.users);
        if (cleanedU && Object.keys(cleanedU).length > 0) {
          safeUsers = {};
          for (const [k, u] of Object.entries(cleanedU)) {
            if (!delSet.has(k.toLowerCase().trim())) {
              safeUsers[k] = u && u.role === 'parent' ? { ...u, category: 'parent', staffKey: '' } : u;
            }
          }
          skipNextUserPushRef.current = true;
          setUsers(safeUsers);
        }
      }

      const currentDeletedT = loadFromStorage<string[]>(STORAGE_KEY_DELETED_THERAPISTS, []);
      const delTSet = new Set(currentDeletedT.map((d) => d.toLowerCase().trim()));
      const safeSched: ScheduleMap = {};
      const bogusKeys: string[] = [];

      if (serverData.schedules) {
        for (const [rk, rv] of Object.entries(serverData.schedules)) {
          if (rv && isParentScheduleEntry(rk, rv, safeUsers)) bogusKeys.push(rk);
        }
        const cleanedS = sanitizeSchedules(serverData.schedules);
        for (const [k, s] of Object.entries(cleanedS || {})) {
          if (!delTSet.has(k.toLowerCase().trim()) && !isParentScheduleEntry(k, s, safeUsers)) {
            safeSched[k] = s;
          }
        }
      }

      const { mergedSchedules, removedKeys } = reconcileTherapistSchedules(
        safeSched,
        safeUsers,
        INITIAL_SCHEDULE_DATA,
        currentDeletedT
      );
      const allBogus = Array.from(new Set([...bogusKeys, ...removedKeys]));
      if (allBogus.length > 0) {
        allBogus.forEach((k) => deleteScheduleFromFirestore(k).catch(() => {}));
        if (Object.keys(mergedSchedules).length > 0) {
          pushSchedulesToServer(mergedSchedules, undefined, 'System Cleanup').catch(() => {});
        }
      }
      if (Object.keys(mergedSchedules).length > 0) {
        skipNextSchedulePushRef.current = true;
        setSchedules(mergedSchedules);
      }

      if (serverData.patientAttendance) {
        setPatientAttendanceRecords((prev) => {
          const merged = mergePatientAttendanceRecords(prev, serverData.patientAttendance!, getPendingRecordIdsSnapshot());
          saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, merged);
          return merged;
        });
      }
      if (Array.isArray(serverData.waitlist)) {
        setWaitlist(serverData.waitlist);
      }
      if (serverData.receipts?.length) {
        const migrated = migrateReceiptsToGrn(serverData.receipts);
        setReceipts(migrated);
        saveToStorage(STORAGE_KEY_RECEIPTS, migrated);
      }
      if (serverData.clientProfiles && Object.keys(serverData.clientProfiles).length > 0) {
        setClientProfiles((prev) => {
          const merged = { ...prev, ...serverData.clientProfiles };
          saveToStorage(STORAGE_KEY_CLIENT_PROFILES, merged);
          return merged;
        });
      }
      if (serverData.announcements?.length) {
        setAnnouncements(serverData.announcements);
        saveToStorage(STORAGE_KEY_ANNOUNCEMENTS, serverData.announcements);
      }
    });

    loadOfflineCollection<ScheduleMap>(OFFLINE_COLLECTION_KEYS.SCHEDULES, {}).then((idbSched) => {
      if (idbSched && Object.keys(idbSched).length > 0) {
        const { cleanedSchedules } = purgeParentSchedules(idbSched, usersRef.current);
        if (Object.keys(cleanedSchedules).length > 0) {
          skipNextSchedulePushRef.current = true;
          setSchedules((prev) => mergeSchedulesPreservingPending(cleanedSchedules, prev, getPendingRecordIdsSnapshot()));
        }
      }
    });

    const unsubQueue = onSyncQueueChanged(setPendingQueueCount);
    const unsubStatus = onRealtimeStatusChange((st, info) => {
      setSyncStatus(st);
      if (info) setSyncStatusMsg(info);
      setIsOnline(isOnlineNow());
    });
    const unsubFlush = onSyncFlushCompleted((result) => {
      if (result.schedules) {
        skipNextSchedulePushRef.current = true;
        setSchedules((prev) => mergeSchedulesPreservingPending(result.schedules!, prev, getPendingRecordIdsSnapshot()));
      }
      if (result.synced > 0) {
        triggerToast(`Auto-Synced ${result.synced} offline record${result.synced === 1 ? '' : 's'} to Cloud!`);
      }
    });

    const unsubSync = initRealtimeSync({
      onSchedulesUpdate: (payload) => {
        const cleaned = sanitizeSchedules(payload?.schedules || payload);
        if (!cleaned || !Object.keys(cleaned).length) return;
        const delTSet = new Set(
          loadFromStorage<string[]>(STORAGE_KEY_DELETED_THERAPISTS, []).map((d) => d.toLowerCase().trim())
        );
        const safeSched: ScheduleMap = {};
        for (const [k, s] of Object.entries(cleaned)) {
          if (!delTSet.has(k.toLowerCase().trim()) && !isParentScheduleEntry(k, s, usersRef.current)) safeSched[k] = s;
        }
        if (Object.keys(safeSched).length > 0) {
          skipNextSchedulePushRef.current = true;
          setSchedules((prev) => mergeSchedulesPreservingPending(prev, safeSched, getPendingRecordIdsSnapshot()));
        }
      },
      onPatientAttendanceUpdate: (payload) => {
        const incoming = payload?.patientAttendance || payload;
        if (incoming && typeof incoming === 'object') {
          setPatientAttendanceRecords((prev) => {
            const merged = mergePatientAttendanceRecords(prev, incoming, getPendingRecordIdsSnapshot());
            saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, merged);
            return merged;
          });
        }
      },
      onUsersUpdate: (payload) => {
        const cleaned = sanitizeUsers(payload?.users || payload);
        if (!cleaned || !Object.keys(cleaned).length) return;
        const delSet = new Set(loadFromStorage<string[]>(STORAGE_KEY_DELETED_USERS, []).map((d) => d.toLowerCase().trim()));
        const safeUsers: Record<string, UserAccount> = {};
        for (const [k, u] of Object.entries(cleaned)) {
          if (!delSet.has(k.toLowerCase().trim())) safeUsers[k] = u;
        }
        skipNextUserPushRef.current = true;
        setUsers(safeUsers);
      },
      onWaitlistUpdate: (payload) => {
        const wl = payload?.waitlist || payload;
        if (Array.isArray(wl)) {
          setWaitlist(wl);
          saveToStorage(STORAGE_KEY_WAITLIST, wl);
        }
      },
      onReceiptsUpdate: (payload) => {
        const list = payload?.receipts || payload;
        if (Array.isArray(list)) {
          const migrated = migrateReceiptsToGrn(list);
          setReceipts(migrated);
          saveToStorage(STORAGE_KEY_RECEIPTS, migrated);
        }
      },
      onClientProfilesUpdate: (payload) => {
        const profs = payload?.clientProfiles || payload;
        if (profs && typeof profs === 'object') {
          setClientProfiles((prev) => {
            const merged = { ...prev, ...profs };
            saveToStorage(STORAGE_KEY_CLIENT_PROFILES, merged);
            return merged;
          });
        }
      },
      onAnnouncementsUpdate: (payload) => {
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
      unsubSync();
      unsubQueue();
      unsubStatus();
      unsubFlush();
    };
  }, []);

  useEffect(() => {
    saveToStorage(STORAGE_KEY_SCHEDULES, schedules);
    saveOfflineCollection(OFFLINE_COLLECTION_KEYS.SCHEDULES, schedules).catch(() => {});
    if (skipNextSchedulePushRef.current) {
      skipNextSchedulePushRef.current = false;
      return;
    }
    pushSchedulesToServer(schedules);
  }, [schedules]);

  useEffect(() => {
    saveToStorage(STORAGE_KEY_USERS, users);
    if (skipNextUserPushRef.current) {
      skipNextUserPushRef.current = false;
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

  const handleSelectBranch = (b: BranchId) => {
    if (!isZohaibAdmin(currentUser)) {
      const locked = normalizeBranchId(currentUser?.branch);
      setActiveBranch(locked);
      triggerToast(`Branch access locked to your assigned facility: ${getBranchDisplayName(locked)}`);
      return;
    }
    setActiveBranch(b);
    saveToStorage('therapy_hub_active_branch_v1', b);
    triggerToast(
      b === 'johar'
        ? 'Switched to Johar Branch (Main Branch & Head Office)'
        : b === 'pechs'
        ? 'Switched to PECHS Branch Campus'
        : 'Switched to Consolidated Both Branches View'
    );
  };

  const branchFilteredTherapists = useMemo(() => {
    const list = Object.values(schedules).filter(
      (t): t is TherapistSchedule => Boolean(t?.key && t?.title && !isParentScheduleEntry(t.key, t, users))
    );
    return activeBranch === 'all' ? list : list.filter((t) => normalizeBranchId(t.branch) === activeBranch);
  }, [schedules, activeBranch, users]);

  const branchFilteredSchedules = useMemo<ScheduleMap>(() => {
    const filtered: ScheduleMap = {};
    for (const [k, v] of Object.entries(schedules)) {
      if (!v || isParentScheduleEntry(k, v, users)) continue;
      if (activeBranch === 'all' || normalizeBranchId(v.branch) === activeBranch) filtered[k] = v;
    }
    return filtered;
  }, [schedules, activeBranch, users]);

  const knownPatientNames = useMemo(() => {
    const set = new Set<string>();
    waitlist.forEach((w) => w.patientName?.trim() && set.add(w.patientName.trim()));
    Object.values(patientAttendanceRecords).forEach((p) => p?.patientName?.trim() && set.add(p.patientName.trim()));
    Object.values(clientProfiles).forEach((cp) => cp?.studentName?.trim() && set.add(cp.studentName.trim()));
    return Array.from(set).sort();
  }, [waitlist, patientAttendanceRecords, clientProfiles]);

  const availableTherapistsList = useMemo(
    () =>
      Object.values(schedules)
        .filter((t) => t && !isParentScheduleEntry(t.key, t, users))
        .map((t) => ({ name: t.title || t.key, dept: t.department, branch: t.branch, shift: t.shift })),
    [schedules, users]
  );

  const handleLoginSuccess = (user: UserAccount) => {
    const safeName = user.name || user.username || 'User';
    const safeUser: UserAccount = {
      ...user,
      name: safeName,
      avatarInitials: user.avatarInitials || (safeName.trim() ? safeName.trim().charAt(0).toUpperCase() : 'U'),
    };
    setCurrentUser(safeUser);
    const targetBranch: BranchId =
      safeUser.role === 'parent' ? normalizeBranchId(safeUser.branch) : gatewayBranch || normalizeBranchId(user.branch);
    setActiveBranch(targetBranch);
    saveToStorage('therapy_hub_active_branch_v1', targetBranch);
    if (user.role === 'staff') setSelectedKey(user.staffKey);
    triggerToast(`Welcome, ${safeName}`);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setGatewayBranch(null);
    setLoginMode('staff');
    localStorage.removeItem(STORAGE_KEY_SESSION);
  };

  const handleIssueReceiptWithParentAutomation = (rawReceipt: DualReceiptRecord) => {
    const grn =
      normalizeGrn(rawReceipt.grn || rawReceipt.receiptNo) || generateNextGrn(receipts, clientProfiles, users, 1005);
    const branchId: 'johar' | 'pechs' =
      rawReceipt.branchId === 'johar' || rawReceipt.branchSubtitle?.toLowerCase().includes('johar') ? 'johar' : 'pechs';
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

    const nextReceipts = receipts.some((r) => r.id === canonicalReceipt.id)
      ? receipts.map((r) => (r.id === canonicalReceipt.id ? canonicalReceipt : r))
      : [canonicalReceipt, ...receipts];

    setReceipts(nextReceipts);
    saveToStorage(STORAGE_KEY_RECEIPTS, nextReceipts);

    const existingProf = clientProfiles[grn];
    const nextProfiles: Record<string, ClientProfile> = {
      ...clientProfiles,
      [grn]: {
        grn,
        studentName,
        guardianName,
        prefix: canonicalReceipt.prefix || existingProf?.prefix,
        phone: canonicalReceipt.parentPhone || existingProf?.phone || '',
        branch: branchId,
        branchName: branchId === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch',
        sessionTimetable: canonicalReceipt.sessionTimetable?.length
          ? canonicalReceipt.sessionTimetable
          : existingProf?.sessionTimetable || [],
        latestReceiptId: canonicalReceipt.id,
        latestBillingMonth: canonicalReceipt.billingMonth || existingProf?.latestBillingMonth,
        createdAt: existingProf?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
    setClientProfiles(nextProfiles);
    saveToStorage(STORAGE_KEY_CLIENT_PROFILES, nextProfiles);

    const uKey = grn.toLowerCase();
    const existingParent = users[uKey];
    const isNewAccount = !existingParent;
    const parentUser: UserAccount = {
      ...(existingParent || {}),
      username: uKey,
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

    const nextUsers = { ...users, [uKey]: parentUser };
    setUsers(nextUsers);
    saveToStorage(STORAGE_KEY_USERS, nextUsers);

    pushReceiptsSafe(nextReceipts, nextProfiles, currentUser?.name);
    pushUsersToServer(nextUsers, undefined, currentUser?.name);
    return { receipt: canonicalReceipt, parentUser, isNewAccount };
  };

  const handleDeleteReceipt = (receiptId: string) => {
    const nextReceipts = receipts.filter((r) => r.id !== receiptId);
    setReceipts(nextReceipts);
    saveToStorage(STORAGE_KEY_RECEIPTS, nextReceipts);
    pushReceiptsSafe(nextReceipts, clientProfiles, currentUser?.name, receiptId);
  };

  const handleDeleteTherapist = (therapistKey: string) => {
    const targetKey =
      Object.keys(schedules).find((k) => k.toLowerCase().trim() === therapistKey.toLowerCase().trim()) || therapistKey;
    if (Object.keys(schedules).length <= 1) {
      triggerToast('Cannot delete the only therapist');
      return;
    }
    const therapistTitle = schedules[targetKey]?.title || targetKey;

    setConfirmDialog({
      isOpen: true,
      title: 'Remove Specialist Roster',
      message: `Are you sure you want to permanently remove specialist '${therapistTitle}'?`,
      onConfirm: () => {
        const cleanKey = targetKey.toLowerCase().trim();
        setDeletedTherapistKeys((prev) => {
          const updated = Array.from(new Set([...prev, targetKey, cleanKey]));
          saveToStorage(STORAGE_KEY_DELETED_THERAPISTS, updated);
          return updated;
        });

        const copy: ScheduleMap = { ...schedules };
        for (const k of Object.keys(copy)) {
          if (k.toLowerCase().trim() === cleanKey) delete copy[k];
        }
        skipNextSchedulePushRef.current = true;
        setSchedules(copy);
        saveToStorage(STORAGE_KEY_SCHEDULES, copy);
        const remaining = Object.keys(copy);
        if (remaining[0]) setSelectedKey(remaining[0]);

        deleteScheduleFromFirestore(targetKey).catch(() => {});
        pushSchedulesToServer(copy, undefined, currentUser?.name, targetKey);
        triggerToast(`Specialist '${therapistTitle}' removed successfully`);
      },
    });
  };

  const handleUpdateUserPermissions = (username: string, permissions: UserPermissions) => {
    const target = users[username];
    if (!target) return;
    const updatedUser: UserAccount = { ...target, permissions };
    const nextUsers = { ...users, [username]: updatedUser };
    skipNextUserPushRef.current = true;
    setUsers(nextUsers);
    saveToStorage(STORAGE_KEY_USERS, nextUsers);
    if (currentUser?.username === username) setCurrentUser(updatedUser);
    pushUsersToServer(nextUsers, undefined, currentUser?.name);
    triggerToast(`Permissions updated for ${target.name || username}`);
  };

  const handleSaveUserProfile = (
    oldUsername: string,
    updatedUser: UserAccount,
    scheduleUpdates?: { title: string; department: string; shift: string; branch: string }
  ) => {
    const nextUsers = { ...users };
    if (oldUsername !== updatedUser.username) {
      delete nextUsers[oldUsername];
      deleteUserFromFirestore(oldUsername).catch(() => {});
    }
    nextUsers[updatedUser.username] = updatedUser;
    skipNextUserPushRef.current = true;
    setUsers(nextUsers);
    saveToStorage(STORAGE_KEY_USERS, nextUsers);
    pushUsersToServer(nextUsers, undefined, currentUser?.name);

    const targetStaffKey = updatedUser.staffKey || selectedKey;
    if (targetStaffKey && targetStaffKey !== 'ALL' && schedules[targetStaffKey]) {
      const nextSchedules: ScheduleMap = {
        ...schedules,
        [targetStaffKey]: {
          ...schedules[targetStaffKey],
          title: scheduleUpdates?.title || updatedUser.name,
          department: scheduleUpdates?.department || updatedUser.dept || schedules[targetStaffKey].department,
          shift: scheduleUpdates?.shift || schedules[targetStaffKey].shift,
          branch: scheduleUpdates?.branch || updatedUser.branch || schedules[targetStaffKey].branch,
        },
      };
      skipNextSchedulePushRef.current = true;
      setSchedules(nextSchedules);
      saveToStorage(STORAGE_KEY_SCHEDULES, nextSchedules);
      pushSchedulesToServer(nextSchedules, undefined, currentUser?.name);
    }

    if (currentUser?.username === oldUsername) setCurrentUser(updatedUser);
    triggerToast(`Profile for ${updatedUser.name} updated & synced!`);
  };

  const activeStaffKey = currentUser?.role === 'staff' ? currentUser.staffKey : selectedKey;
  const activeSchedule =
    schedules[activeStaffKey] || branchFilteredTherapists[0] || INITIAL_SCHEDULE_DATA['MS SHAWANA'];
  const isAdmin = currentUser?.role === 'admin' || currentUser?.category === 'admin';
  const isPrivileged = isAdmin || currentUser?.role === 'management' || currentUser?.category === 'management';

  const commitSlotMutation = (
    action: 'create' | 'update' | 'delete',
    therapistKey: string,
    recordId: string,
    updatedSchedule: TherapistSchedule,
    slot?: ScheduleSlot,
    shift?: string
  ) => {
    const nextSchedules: ScheduleMap = { ...schedules, [therapistKey]: updatedSchedule };
    skipNextSchedulePushRef.current = true;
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
        skipNextSchedulePushRef.current = true;
        setSchedules(res.schedules);
      }
    });
  };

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

  if (currentUser.role === 'parent') {
    const myGrn = normalizeGrn(currentUser.grn || currentUser.username);
    const myProfile = clientProfiles[myGrn];
    const myReceipts = receipts.filter((r) => normalizeGrn(r.grn || r.receiptNo) === myGrn);
    const myLiveSessions = buildClientLiveSchedule({
      grn: myGrn,
      studentName: currentUser.studentName || myProfile?.studentName,
      guardianName: currentUser.guardianName || myProfile?.guardianName,
      schedules,
      receipts: myReceipts,
      clientProfile: myProfile,
    });
    const myBranch = myProfile?.branch || normalizeBranchId(currentUser.branch);
    const myAnnouncements = announcements.filter((a) => a.isActive && (a.branch === 'all' || a.branch === myBranch));

    return (
      <ParentPortalView
        currentUser={currentUser}
        clientProfile={myProfile}
        liveSessions={myLiveSessions}
        receipts={myReceipts}
        announcements={myAnnouncements}
        theme={theme}
        onSelectTheme={setTheme}
        onChangePassword={(newPassword) => {
          const key = currentUser.username.toLowerCase();
          const updatedUser: UserAccount = {
            ...currentUser,
            pass: newPassword,
            passwordChangedAt: new Date().toISOString(),
          };
          const nextUsers = { ...users, [key]: updatedUser };
          setCurrentUser(updatedUser);
          setUsers(nextUsers);
          saveToStorage(STORAGE_KEY_USERS, nextUsers);
          pushUsersToServer(nextUsers, undefined, currentUser.name);
          triggerToast('Parent Portal password updated successfully!');
        }}
        onLogout={handleLogout}
        onShowToast={triggerToast}
      />
    );
  }

  const stats = activeSchedule
    ? getScheduleStats(activeSchedule)
    : { totalSlots: 0, bookedSlots: 0, openSlots: 0, breakSlots: 0, uniquePatients: 0 };

  const rootThemeClass = THEME_CLASSES[theme] || THEME_CLASSES.executive;

  return (
    <div className={`min-h-screen flex ${rootThemeClass} antialiased`}>
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50">
          <div className="bg-emerald-600 text-white font-bold text-xs px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2 border border-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      <Sidebar
        currentUser={currentUser}
        allTherapists={branchFilteredTherapists}
        selectedKey={selectedKey}
        onSelectTherapist={setSelectedKey}
        onOpenAddTherapist={() => setIsAddTherapistOpen(true)}
        onOpenManageUsers={() => setIsManageUsersOpen(true)}
        onOpenEditCurrentTherapist={() => {
          setSettingsInitialTab('profile');
          setEditingProfileUser(currentUser);
          setIsEditProfileOpen(true);
        }}
        onOpenSettingsTab={(tab) => {
          setSettingsInitialTab(tab);
          setEditingProfileUser(currentUser);
          setIsEditProfileOpen(true);
        }}
        onDeleteTherapist={handleDeleteTherapist}
        stats={stats}
        hideEmptyCells={hideEmptyCells}
        onToggleHideEmptyCells={setHideEmptyCells}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onExportAllCsv={() => {
          exportAllSchedulesToCsv(schedules);
          triggerToast('All schedules exported to CSV');
        }}
        theme={theme}
        onSelectTheme={setTheme}
        activeTab={activePortalTab}
        onSelectTab={setActivePortalTab}
        activeBranch={activeBranch}
        onSelectBranch={handleSelectBranch}
        onOpenDualReceipt={() => setIsDualReceiptOpen(true)}
        waitlistCount={waitlist.filter((w) => w.status === 'waiting').length}
      />

      <main className="flex-1 flex flex-col min-w-0 p-3 sm:p-6 lg:p-8 pb-24 lg:pb-8 overflow-y-auto">
        <div className="flex items-center justify-between gap-3 mb-6 border-b border-slate-800/80 pb-4 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-cyan-400" />
              <span>{syncStatusMsg}</span>
              {pendingQueueCount > 0 && <span className="text-amber-300 font-mono">({pendingQueueCount} queued)</span>}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isManualSyncing}
              onClick={async () => {
                if (!isOnlineNow()) {
                  setIsOnline(false);
                  setSyncStatus('offline');
                  triggerToast('Offline Mode — changes queued locally');
                  return;
                }
                setIsManualSyncing(true);
                try {
                  const res = await flushPendingSyncQueue();
                  const serverData = await fetchServerClinicData();
                  if (serverData?.schedules) {
                    skipNextSchedulePushRef.current = true;
                    setSchedules((prev) =>
                      mergeSchedulesPreservingPending(prev, serverData.schedules!, getPendingRecordIdsSnapshot())
                    );
                  }
                  setSyncStatus('connected');
                  triggerToast(res.synced > 0 ? `Synced ${res.synced} records` : 'Cloud up to date');
                } finally {
                  setIsManualSyncing(false);
                }
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 border border-slate-700 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isManualSyncing ? 'animate-spin' : ''}`} />
              <span>Sync Now</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl text-xs font-black bg-rose-600 text-white flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        </div>

        {activePortalTab === 'erp' && (
          <MiniErpPortal
            currentUser={currentUser}
            activeBranch={activeBranch}
            theme={theme}
            onRequestConfirm={(title, message, onConfirm) => setConfirmDialog({ isOpen: true, title, message, onConfirm })}
            onShowToast={triggerToast}
          />
        )}
        {activePortalTab === 'receipts' && (
          <ReceiptsBillingPortal
            theme={theme}
            activeBranch={activeBranch}
            onShowToast={triggerToast}
            onRequestConfirm={(title, message, onConfirm) => setConfirmDialog({ isOpen: true, title, message, onConfirm })}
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
            onResetParentPassword={(grn) => {
              const cleanGrn = normalizeGrn(grn);
              const uKey = cleanGrn.toLowerCase();
              const existing = users[uKey];
              if (!existing) return null;
              const newPass = generateSecureParentPassword();
              const nextUsers = {
                ...users,
                [uKey]: { ...existing, pass: newPass, passwordChangedAt: new Date().toISOString() },
              };
              setUsers(nextUsers);
              saveToStorage(STORAGE_KEY_USERS, nextUsers);
              pushUsersToServer(nextUsers, undefined, currentUser.name);
              return nextUsers[uKey];
            }}
            onSaveAnnouncement={(ann) => {
              const updated = [ann, ...announcements.filter((a) => a.id !== ann.id)];
              setAnnouncements(updated);
              saveToStorage(STORAGE_KEY_ANNOUNCEMENTS, updated);
              pushAnnouncementsToServer(updated, currentUser.name);
            }}
            onDeleteAnnouncement={(id) => {
              const updated = announcements.filter((a) => a.id !== id);
              setAnnouncements(updated);
              saveToStorage(STORAGE_KEY_ANNOUNCEMENTS, updated);
              pushAnnouncementsToServer(updated, currentUser.name, id);
            }}
          />
        )}
        {activePortalTab === 'attendance' && (
          <AttendancePortal
            currentUser={currentUser}
            users={users}
            onAddUser={(u) => {
              const nextUsers = { ...users, [u.username.toLowerCase()]: u };
              setUsers(nextUsers);
              saveToStorage(STORAGE_KEY_USERS, nextUsers);
              pushUsersToServer(nextUsers);
            }}
            onDeleteUser={(uname) => {
              const nextUsers = { ...users };
              delete nextUsers[uname.toLowerCase()];
              setUsers(nextUsers);
              saveToStorage(STORAGE_KEY_USERS, nextUsers);
              deleteUserFromFirestore(uname).catch(() => {});
            }}
            theme={theme}
            activeBranch={activeBranch}
            onLogout={handleLogout}
            onRequestConfirm={(title, message, onConfirm) => setConfirmDialog({ isOpen: true, title, message, onConfirm })}
            onShowToast={triggerToast}
          />
        )}
        {activePortalTab === 'patient-attendance' && (
          <PatientAttendancePortal
            currentUser={currentUser}
            schedules={branchFilteredSchedules}
            theme={theme}
            records={patientAttendanceRecords}
            onUpdateRecords={handleUpdatePatientAttendanceRecords}
            onShowToast={triggerToast}
          />
        )}
        {activePortalTab === 'waitlist' && (
          <WaitlistPortal
            currentUser={currentUser}
            theme={theme}
            waitlist={waitlist}
            schedules={branchFilteredSchedules}
            onUpdateWaitlist={handleUpdateWaitlist}
            onUpdateSchedules={(next, audit, toast) => {
              const merged = { ...schedules, ...next };
              skipNextSchedulePushRef.current = true;
              setSchedules(merged);
              saveToStorage(STORAGE_KEY_SCHEDULES, merged);
              if (audit && isOnlineNow()) pushSchedulesToServer(merged, audit, currentUser.name);
              if (toast) triggerToast(toast);
            }}
            onShowToast={triggerToast}
            onNavigateToSchedule={(key) => {
              setSelectedKey(key);
              setActivePortalTab('schedules');
            }}
          />
        )}
        {activePortalTab === 'messages' && (
          <LiveMessagesPortal currentUser={currentUser} users={users} theme={theme} onShowToast={triggerToast} />
        )}
        {activePortalTab === 'documents' && (
          <DocumentsHubPortal currentUser={currentUser} users={users} theme={theme} onShowToast={triggerToast} />
        )}
        {activePortalTab === 'schedules' && activeSchedule && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 no-print">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('matrix')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    scheduleViewMode === 'matrix' ? 'bg-cyan-600 text-white' : 'bg-slate-900 text-slate-300'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" /> Grid
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('analytics')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    scheduleViewMode === 'analytics' ? 'bg-cyan-600 text-white' : 'bg-slate-900 text-slate-300'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" /> Analytics
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPrintModalMode('single');
                    setIsPrintModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportScheduleToCsv(activeSchedule);
                    triggerToast('CSV exported');
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 border border-slate-700 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            {(scheduleViewMode === 'analytics' || scheduleViewMode === 'both') && (
              <ScheduleAnalyticsDashboard
                schedules={schedules}
                selectedTherapistKey={selectedKey}
                onSelectTherapist={setSelectedKey}
                theme={theme}
                activeBranch={activeBranch}
              />
            )}

            {(scheduleViewMode === 'matrix' || scheduleViewMode === 'both') && (
              <ScheduleTable
                schedule={activeSchedule}
                isAdmin={isAdmin}
                hideEmptyCells={hideEmptyCells}
                onUpdateSlotTime={(idx, time) => {
                  const slot = activeSchedule.slots[idx];
                  if (!slot) return;
                  const slots = [...activeSchedule.slots];
                  slots[idx] = { ...slot, time, updatedAt: new Date().toISOString() };
                  commitSlotMutation('update', activeStaffKey, slot.id, { ...activeSchedule, slots }, slots[idx]);
                }}
                onUpdateSlotDayTime={(idx, day, time) => {
                  const slot = activeSchedule.slots[idx];
                  if (!slot) return;
                  const slots = [...activeSchedule.slots];
                  slots[idx] = { ...slot, dayTimes: { ...(slot.dayTimes || {}), [day]: time } };
                  commitSlotMutation('update', activeStaffKey, slot.id, { ...activeSchedule, slots }, slots[idx]);
                }}
                onUpdateSlotCell={(idx, day, value) => {
                  const slot = activeSchedule.slots[idx];
                  if (!slot) return;
                  const slots = [...activeSchedule.slots];
                  slots[idx] = { ...slot, [day]: value, updatedAt: new Date().toISOString() };
                  commitSlotMutation('update', activeStaffKey, slot.id, { ...activeSchedule, slots }, slots[idx]);
                }}
                onToggleBreak={(idx) => {
                  const slot = activeSchedule.slots[idx];
                  if (!slot) return;
                  const nextBreak = !slot.isBreak;
                  const slots = [...activeSchedule.slots];
                  slots[idx] = {
                    ...slot,
                    isBreak: nextBreak,
                    mon: nextBreak ? 'BREAK' : '',
                    tue: nextBreak ? 'BREAK' : '',
                    wed: nextBreak ? 'BREAK' : '',
                    thu: nextBreak ? 'BREAK' : '',
                    fri: nextBreak ? 'BREAK' : '',
                    sat: nextBreak ? 'BREAK' : '',
                  };
                  commitSlotMutation('update', activeStaffKey, slot.id, { ...activeSchedule, slots }, slots[idx]);
                }}
                onDeleteSlot={(idx) => {
                  const target = activeSchedule.slots[idx];
                  const slots = activeSchedule.slots.filter((_, i) => i !== idx);
                  commitSlotMutation(
                    'delete',
                    activeStaffKey,
                    target?.id || `slot-${idx}`,
                    { ...activeSchedule, slots },
                    target
                  );
                }}
                onUpdateShift={(shift) =>
                  commitSlotMutation(
                    'update',
                    activeStaffKey,
                    `shift:${activeStaffKey}`,
                    { ...activeSchedule, shift },
                    undefined,
                    shift
                  )
                }
                onOpenAddSlotModal={() => setIsAddSlotOpen(true)}
                onAddSlot={(newSlot) => {
                  const stamped = { ...newSlot, id: newSlot.id || generateUUID(), updatedAt: new Date().toISOString() };
                  commitSlotMutation(
                    'create',
                    activeStaffKey,
                    stamped.id,
                    { ...activeSchedule, slots: [...activeSchedule.slots, stamped] },
                    stamped
                  );
                }}
                onAddSlotForDay={(day, customTime, patientName) => {
                  const last = getLastSlotTiming(activeSchedule, day);
                  const computedTime = customTime || (last ? calculateNextSlotTime(last, 45) : '09:45 AM - 10:30 AM');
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
                    dayTimes: { [day]: computedTime },
                    ...(patientName ? { [day]: patientName } : {}),
                  };
                  commitSlotMutation(
                    'create',
                    activeStaffKey,
                    newSlot.id,
                    { ...activeSchedule, slots: [...activeSchedule.slots, newSlot] },
                    newSlot
                  );
                }}
                onToggleSlotOffStatus={(idx, day, isOff, reason) => {
                  const slot = activeSchedule.slots[idx];
                  if (!slot) return;
                  const slots = [...activeSchedule.slots];
                  slots[idx] = {
                    ...slot,
                    slotOffStatus: {
                      ...(slot.slotOffStatus || {}),
                      [day]: isOff
                        ? {
                            isOff: true,
                            reason: reason || 'Absent / On Leave',
                            date: new Date().toISOString().split('T')[0],
                            markedBy: currentUser.name,
                          }
                        : { isOff: false },
                    },
                  };
                  commitSlotMutation('update', activeStaffKey, slot.id, { ...activeSchedule, slots }, slots[idx]);
                }}
                onOpenEditProfile={() => {
                  setSettingsInitialTab('profile');
                  setEditingProfileUser(currentUser);
                  setIsEditProfileOpen(true);
                }}
                clientProfiles={clientProfiles}
                users={users}
                receipts={receipts}
                onShowToast={triggerToast}
                theme={theme}
              />
            )}
          </>
        )}

        {printMode === 'all' && <PrintAllStaffView schedules={schedules} hideEmptyCells={hideEmptyCells} printMode={printMode} />}
      </main>

      {isPrivileged && (
        <AddTherapistModal
          isOpen={isAddTherapistOpen}
          onClose={() => setIsAddTherapistOpen(false)}
          onAdd={(t, u) => {
            const key = (t.key || t.title).trim().toUpperCase();
            const nextSchedules = { ...schedules, [key]: { ...t, key } };
            setSchedules(nextSchedules);
            saveToStorage(STORAGE_KEY_SCHEDULES, nextSchedules);
            pushSchedulesToServer(nextSchedules, undefined, currentUser.name);
            if (u) {
              const nextUsers = { ...users, [u.username.toLowerCase()]: { ...u, staffKey: key } };
              setUsers(nextUsers);
              saveToStorage(STORAGE_KEY_USERS, nextUsers);
              pushUsersToServer(nextUsers);
            }
          }}
          theme={theme}
        />
      )}

      {isPrivileged && (
        <AddSlotModal
          isOpen={isAddSlotOpen}
          onClose={() => setIsAddSlotOpen(false)}
          onAddSlot={(newSlot) => {
            const stamped = { ...newSlot, id: newSlot.id || generateUUID() };
            commitSlotMutation(
              'create',
              activeStaffKey,
              stamped.id,
              { ...activeSchedule, slots: [...activeSchedule.slots, stamped] },
              stamped
            );
          }}
          lastSlotTime={activeSchedule?.slots[activeSchedule.slots.length - 1]?.time || ''}
          theme={theme}
        />
      )}

      <ManageUsersModal
        isOpen={isManageUsersOpen}
        onClose={() => setIsManageUsersOpen(false)}
        currentUser={currentUser}
        users={users}
        onAddUser={(u, sched) => {
          const nextUsers = { ...users, [u.username.toLowerCase()]: u };
          setUsers(nextUsers);
          saveToStorage(STORAGE_KEY_USERS, nextUsers);
          pushUsersToServer(nextUsers);
          if (sched?.key) {
            const nextSched = { ...schedules, [sched.key.toUpperCase()]: sched };
            setSchedules(nextSched);
            saveToStorage(STORAGE_KEY_SCHEDULES, nextSched);
            pushSchedulesToServer(nextSched);
          }
        }}
        onUpdatePassword={(uname, pass) => {
          if (!users[uname]) return;
          const nextUsers = { ...users, [uname]: { ...users[uname], pass } };
          setUsers(nextUsers);
          saveToStorage(STORAGE_KEY_USERS, nextUsers);
          pushUsersToServer(nextUsers);
        }}
        onDeleteUser={(uname) => {
          const nextUsers = { ...users };
          delete nextUsers[uname.toLowerCase()];
          setUsers(nextUsers);
          saveToStorage(STORAGE_KEY_USERS, nextUsers);
          deleteUserFromFirestore(uname).catch(() => {});
        }}
        onOpenEditProfile={(u) => {
          setSettingsInitialTab('profile');
          setEditingProfileUser(u);
          setIsEditProfileOpen(true);
        }}
        onUpdatePermissions={handleUpdateUserPermissions}
        schedules={schedules}
        onDeleteTherapist={handleDeleteTherapist}
        theme={theme}
      />

      {isEditProfileOpen && (
        <EditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => {
            setIsEditProfileOpen(false);
            setEditingProfileUser(null);
          }}
          user={editingProfileUser}
          currentUser={currentUser}
          schedule={activeSchedule}
          existingUsers={users}
          onSave={handleSaveUserProfile}
          theme={theme}
          onSelectTheme={setTheme}
          initialTab={settingsInitialTab}
          onOpenManageUsers={() => setIsManageUsersOpen(true)}
          onUpdatePassword={(uname, pass) => {
            if (!users[uname]) return;
            const nextUsers = { ...users, [uname]: { ...users[uname], pass } };
            setUsers(nextUsers);
            saveToStorage(STORAGE_KEY_USERS, nextUsers);
            pushUsersToServer(nextUsers);
          }}
          onDeleteUser={(uname) => {
            const nextUsers = { ...users };
            delete nextUsers[uname.toLowerCase()];
            setUsers(nextUsers);
            saveToStorage(STORAGE_KEY_USERS, nextUsers);
            deleteUserFromFirestore(uname).catch(() => {});
          }}
          onAddUser={(u) => {
            const nextUsers = { ...users, [u.username.toLowerCase()]: u };
            setUsers(nextUsers);
            saveToStorage(STORAGE_KEY_USERS, nextUsers);
            pushUsersToServer(nextUsers);
          }}
        />
      )}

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

      <ConfirmDialog
        state={confirmDialog}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        theme={theme}
      />

      <MobileBottomNav
        activeTab={activePortalTab}
        onSelectTab={setActivePortalTab}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onLogout={handleLogout}
        currentUser={currentUser}
        theme={theme}
        waitlistCount={waitlist.filter((w) => w.status === 'waiting').length}
      />
    </div>
  );
}
