import {
  ScheduleMap,
  UserAccount,
  AttendanceLog,
  PatientAttendanceRecord,
  AuditLogEntry,
  WaitlistEntry,
  TherapistSchedule,
  ScheduleSlot,
  DualReceiptRecord,
  ClientProfile,
  ClinicAnnouncement,
} from '../types';
import {
  saveSchedulesToFirestore,
  upsertScheduleInFirestore,
  saveUsersToFirestore,
  saveWaitlistToFirestore,
  savePatientAttendanceToFirestore,
  upsertPatientAttendanceRecordInFirestore,
  saveStaffAttendanceToFirestore,
  upsertStaffAttendanceLogInFirestore,
  deleteStaffAttendanceLogInFirestore,
  fetchSchedulesFromFirestore,
  fetchUsersFromFirestore,
  fetchWaitlistFromFirestore,
  fetchPatientAttendanceFromFirestore,
  fetchStaffAttendanceFromFirestore,
  subscribeToFirestoreUpdates,
  deleteScheduleFromFirestore,
  deleteUserFromFirestore,
  saveReceiptsToFirestore,
  fetchReceiptsFromFirestore,
  deleteReceiptFromFirestore,
  saveClientProfilesToFirestore,
  fetchClientProfilesFromFirestore,
  saveAnnouncementsToFirestore,
  fetchAnnouncementsFromFirestore,
  deleteAnnouncementFromFirestore,
} from '../firebase';
import {
  OFFLINE_COLLECTION_KEYS,
  applyQueuedSlotOperation,
  enqueueSyncOperation,
  getPendingRecordIdsSnapshot,
  getPendingSyncQueue,
  loadOfflineCollection,
  mergeAttendanceLogs,
  mergePatientAttendanceRecords,
  mergeSchedulesPreservingPending,
  pruneOldSyncedQueueItems,
  saveOfflineCollection,
  updateSyncQueueItemStatus,
} from './offlineStorage';

export type SyncStatus = 'connected' | 'syncing' | 'offline' | 'connecting';

interface RealtimeCallbacks {
  onSchedulesUpdate?: (data: { schedules: ScheduleMap; auditEntry?: AuditLogEntry; modifiedBy?: string }) => void;
  onUsersUpdate?: (data: { users: Record<string, UserAccount>; auditEntry?: AuditLogEntry; modifiedBy?: string }) => void;
  onPatientAttendanceUpdate?: (data: { patientAttendance: Record<string, PatientAttendanceRecord>; auditEntry?: AuditLogEntry; modifiedBy?: string }) => void;
  onAttendanceUpdate?: (data: { attendanceLogs: AttendanceLog[]; modifiedBy?: string }) => void;
  onMessagesUpdate?: (data: { messages: any[]; newMessage?: any; modifiedBy?: string }) => void;
  onDocumentsUpdate?: (data: { documents: any[]; modifiedBy?: string }) => void;
  onWaitlistUpdate?: (data: { waitlist: WaitlistEntry[]; auditEntry?: AuditLogEntry; modifiedBy?: string }) => void;
  onReceiptsUpdate?: (data: { receipts: DualReceiptRecord[]; clientProfiles?: Record<string, ClientProfile>; modifiedBy?: string }) => void;
  onClientProfilesUpdate?: (data: { clientProfiles: Record<string, ClientProfile>; modifiedBy?: string }) => void;
  onAnnouncementsUpdate?: (data: { announcements: ClinicAnnouncement[]; modifiedBy?: string }) => void;
  onAuditLogUpdate?: (entry: AuditLogEntry) => void;
  onFullSync?: (data: {
    schedules?: ScheduleMap;
    users?: Record<string, UserAccount>;
    attendanceLogs?: AttendanceLog[];
    patientAttendance?: Record<string, PatientAttendanceRecord>;
    auditLogs?: AuditLogEntry[];
    messages?: any[];
    documents?: any[];
    waitlist?: WaitlistEntry[];
    receipts?: DualReceiptRecord[];
    clientProfiles?: Record<string, ClientProfile>;
    announcements?: ClinicAnnouncement[];
    modifiedBy?: string;
  }) => void;
  onStatusChange?: (status: SyncStatus, info?: string) => void;
  onNetworkChange?: (isOnline: boolean) => void;
}

let eventSource: EventSource | null = null;
let broadcastChannel: BroadcastChannel | null = null;
let reconnectTimer: any = null;
let currentStatus: SyncStatus = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'connecting';
let activeFlushPromise: Promise<{ processed: number; synced: number; failed: number }> | null = null;

// Status & flush listeners so App header and AttendancePortal stay synchronized
const statusListeners = new Set<(status: SyncStatus, info?: string) => void>();
const flushCompleteListeners = new Set<(result: {
  synced: number;
  failed: number;
  schedules?: ScheduleMap;
  patientAttendance?: Record<string, PatientAttendanceRecord>;
  attendanceLogs?: AttendanceLog[];
}) => void>();

export function isOnlineNow(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function onRealtimeStatusChange(fn: (status: SyncStatus, info?: string) => void): () => void {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

export function onSyncFlushCompleted(
  fn: (result: {
    synced: number;
    failed: number;
    schedules?: ScheduleMap;
    patientAttendance?: Record<string, PatientAttendanceRecord>;
    attendanceLogs?: AttendanceLog[];
  }) => void
): () => void {
  flushCompleteListeners.add(fn);
  return () => flushCompleteListeners.delete(fn);
}

function emitStatus(status: SyncStatus, info?: string) {
  currentStatus = status;
  statusListeners.forEach((fn) => {
    try {
      fn(status, info);
    } catch {
      // ignore
    }
  });
}

// Multi-tab BroadcastChannel
try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    broadcastChannel = new BroadcastChannel('therapy_hub_realtime_channel');
  }
} catch (e) {
  console.warn('[Realtime] BroadcastChannel unavailable:', e);
}

export function initRealtimeSync(callbacks: RealtimeCallbacks): () => void {
  const notifyStatus = (status: SyncStatus, info?: string) => {
    emitStatus(status, info);
    callbacks.onStatusChange?.(status, info);
  };

  // 1. BroadcastChannel listener for local cross-tab instant sync
  const handleBroadcastMessage = (event: MessageEvent) => {
    if (!event.data) return;
    const { type, data } = event.data;

    if (type === 'schedules_updated' && callbacks.onSchedulesUpdate) {
      callbacks.onSchedulesUpdate(data);
    } else if (type === 'users_updated' && callbacks.onUsersUpdate) {
      callbacks.onUsersUpdate(data);
    } else if (type === 'patient_attendance_updated' && callbacks.onPatientAttendanceUpdate) {
      callbacks.onPatientAttendanceUpdate(data);
    } else if (type === 'attendance_updated' && callbacks.onAttendanceUpdate) {
      callbacks.onAttendanceUpdate(data);
    } else if (type === 'messages_updated' && callbacks.onMessagesUpdate) {
      callbacks.onMessagesUpdate(data);
    } else if (type === 'documents_updated' && callbacks.onDocumentsUpdate) {
      callbacks.onDocumentsUpdate(data);
    } else if (type === 'waitlist_updated' && callbacks.onWaitlistUpdate) {
      callbacks.onWaitlistUpdate(data);
    } else if (type === 'receipts_updated' && callbacks.onReceiptsUpdate) {
      callbacks.onReceiptsUpdate(data);
    } else if (type === 'client_profiles_updated' && callbacks.onClientProfilesUpdate) {
      callbacks.onClientProfilesUpdate(data);
    } else if (type === 'announcements_updated' && callbacks.onAnnouncementsUpdate) {
      callbacks.onAnnouncementsUpdate(data);
    } else if (type === 'audit_log_updated' && callbacks.onAuditLogUpdate) {
      callbacks.onAuditLogUpdate(data);
    } else if (type === 'sync_updated' && callbacks.onFullSync) {
      callbacks.onFullSync(data);
    }
  };

  if (broadcastChannel) {
    broadcastChannel.addEventListener('message', handleBroadcastMessage);
  }

  // 2. Server-Sent Events (SSE) for cross-device/online multi-client sync
  function connectSSE() {
    if (typeof window === 'undefined') return;
    if (!isOnlineNow()) {
      notifyStatus('offline', 'Offline Mode (Saving Locally)');
      return;
    }

    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }

    notifyStatus('connecting', 'Connecting to real-time cloud server...');

    try {
      eventSource = new EventSource('/api/events');

      eventSource.onopen = () => {
        if (!isOnlineNow()) return;
        notifyStatus('connected', 'Online (Synced)');
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
      };

      eventSource.onmessage = (e) => {
        try {
          const payload = JSON.parse(e.data);
          const { type, data } = payload;

          if (type === 'connected') {
            if (isOnlineNow()) {
              notifyStatus('connected', 'Online (Synced)');
            }
          } else if (type === 'schedules_updated' && callbacks.onSchedulesUpdate) {
            callbacks.onSchedulesUpdate(data.schedules ? data : { schedules: data });
            if (isOnlineNow()) notifyStatus('connected', 'Schedules synced across online clients');
          } else if (type === 'users_updated' && callbacks.onUsersUpdate) {
            callbacks.onUsersUpdate(data.users ? data : { users: data });
            if (isOnlineNow()) notifyStatus('connected', 'User profiles synced across online clients');
          } else if (type === 'patient_attendance_updated' && callbacks.onPatientAttendanceUpdate) {
            callbacks.onPatientAttendanceUpdate(data.patientAttendance ? data : { patientAttendance: data });
            if (isOnlineNow()) notifyStatus('connected', 'Patient attendance synced across online clients');
          } else if (type === 'attendance_updated' && callbacks.onAttendanceUpdate) {
            callbacks.onAttendanceUpdate(data.attendanceLogs ? data : { attendanceLogs: data });
            if (isOnlineNow()) notifyStatus('connected', 'Staff attendance synced across online clients');
          } else if (type === 'messages_updated' && callbacks.onMessagesUpdate) {
            callbacks.onMessagesUpdate(data);
            if (isOnlineNow()) notifyStatus('connected', 'Live chat messages updated');
          } else if (type === 'documents_updated' && callbacks.onDocumentsUpdate) {
            callbacks.onDocumentsUpdate(data);
            if (isOnlineNow()) notifyStatus('connected', 'Documents hub synced');
          } else if (type === 'waitlist_updated' && callbacks.onWaitlistUpdate) {
            callbacks.onWaitlistUpdate(data.waitlist ? data : { waitlist: data });
            if (isOnlineNow()) notifyStatus('connected', 'Patient waitlist synced across online clients');
          } else if (type === 'receipts_updated' && callbacks.onReceiptsUpdate) {
            callbacks.onReceiptsUpdate(data.receipts ? data : { receipts: data });
            if (isOnlineNow()) notifyStatus('connected', 'GRN Receipts synced');
          } else if (type === 'client_profiles_updated' && callbacks.onClientProfilesUpdate) {
            callbacks.onClientProfilesUpdate(data.clientProfiles ? data : { clientProfiles: data });
          } else if (type === 'announcements_updated' && callbacks.onAnnouncementsUpdate) {
            callbacks.onAnnouncementsUpdate(data.announcements ? data : { announcements: data });
          } else if (type === 'audit_log_updated' && callbacks.onAuditLogUpdate) {
            callbacks.onAuditLogUpdate(data);
          } else if (type === 'sync_updated' && callbacks.onFullSync) {
            callbacks.onFullSync(data);
            if (isOnlineNow()) notifyStatus('connected', 'Online (Synced)');
          }
        } catch (err) {
          console.warn('[Realtime SSE] Non-JSON message:', e.data);
        }
      };

      eventSource.onerror = () => {
        if (!isOnlineNow()) {
          notifyStatus('offline', 'Offline Mode (Saving Locally)');
        }
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        // Auto-reconnect after 4 seconds if back online
        if (!reconnectTimer && isOnlineNow()) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            if (isOnlineNow()) connectSSE();
          }, 4000);
        }
      };
    } catch (err) {
      console.warn('[Realtime] Failed to initialize EventSource:', err);
      notifyStatus(isOnlineNow() ? 'connected' : 'offline', 'Offline Mode (Saving Locally)');
    }
  }

  // 3. Real-time Network Connectivity Listeners ('online' and 'offline')
  const handleOnline = () => {
    callbacks.onNetworkChange?.(true);
    notifyStatus('syncing', 'Reconnected — synchronizing queued records...');
    connectSSE();
    flushPendingSyncQueue().catch((err) => {
      console.warn('[OfflineSync] Auto-flush on online failed:', err);
    });
  };

  const handleOffline = () => {
    callbacks.onNetworkChange?.(false);
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    notifyStatus('offline', 'Offline Mode (Saving Locally)');
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  }

  if (isOnlineNow()) {
    connectSSE();
    // Flush any pending queue items left over from an earlier offline session
    getPendingSyncQueue().then((pending) => {
      if (pending.length > 0) {
        flushPendingSyncQueue().catch(() => {});
      }
    });
  } else {
    notifyStatus('offline', 'Offline Mode (Saving Locally)');
  }

  // 4. Firestore Real-Time Listeners (Cloud Database Sync)
  let firestoreUnsub: (() => void) | null = null;
  try {
    firestoreUnsub = subscribeToFirestoreUpdates({
      onSchedules: (schedules) => {
        try {
          const rawDeleted =
            typeof window !== 'undefined' ? localStorage.getItem('therapy_hub_deleted_therapists_v1') : null;
          const deletedKeys = rawDeleted ? JSON.parse(rawDeleted) : [];
          const delSet = new Set((deletedKeys as string[]).map((k) => k.toLowerCase().trim()));
          const safe: Record<string, any> = {};
          for (const [k, v] of Object.entries(schedules || {})) {
            if (!delSet.has(k.toLowerCase().trim())) {
              safe[k] = v;
            }
          }
          callbacks.onSchedulesUpdate?.({ schedules: safe as any, modifiedBy: 'Firestore Cloud' });
        } catch {
          callbacks.onSchedulesUpdate?.({ schedules: schedules as any, modifiedBy: 'Firestore Cloud' });
        }
      },
      onUsers: (users) => {
        callbacks.onUsersUpdate?.({ users: users as any, modifiedBy: 'Firestore Cloud' });
      },
      onWaitlist: (waitlist) => {
        callbacks.onWaitlistUpdate?.({ waitlist: waitlist as any, modifiedBy: 'Firestore Cloud' });
      },
      onPatientAttendance: (records) => {
        callbacks.onPatientAttendanceUpdate?.({ patientAttendance: records as any, modifiedBy: 'Firestore Cloud' });
      },
      onStaffAttendance: (logs) => {
        callbacks.onAttendanceUpdate?.({ attendanceLogs: logs, modifiedBy: 'Firestore Cloud' });
      },
      onReceipts: (receipts) => {
        callbacks.onReceiptsUpdate?.({ receipts, modifiedBy: 'Firestore Cloud' });
      },
      onClientProfiles: (clientProfiles) => {
        callbacks.onClientProfilesUpdate?.({ clientProfiles, modifiedBy: 'Firestore Cloud' });
      },
      onAnnouncements: (announcements) => {
        callbacks.onAnnouncementsUpdate?.({ announcements, modifiedBy: 'Firestore Cloud' });
      },
    });
  } catch (fsErr) {
    console.warn('[Realtime] Firestore live listener initialization fallback:', fsErr);
  }

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    }
    if (firestoreUnsub) {
      firestoreUnsub();
      firestoreUnsub = null;
    }
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (broadcastChannel) {
      broadcastChannel.removeEventListener('message', handleBroadcastMessage);
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };
}

// ==========================================
// Pending Sync Queue Chronological Processor
// ==========================================
export async function flushPendingSyncQueue(): Promise<{
  processed: number;
  synced: number;
  failed: number;
}> {
  if (!isOnlineNow()) {
    emitStatus('offline', 'Offline Mode (Saving Locally)');
    return { processed: 0, synced: 0, failed: 0 };
  }

  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async () => {
    const queue = await getPendingSyncQueue();
    if (queue.length === 0) {
      emitStatus('connected', 'Online (Synced)');
      return { processed: 0, synced: 0, failed: 0 };
    }

    emitStatus('syncing', `Syncing ${queue.length} queued record${queue.length === 1 ? '' : 's'}...`);

    let synced = 0;
    let failed = 0;

    // Load latest offline collections to apply and mark synced deterministically
    let localStaffLogs = await loadOfflineCollection<AttendanceLog[]>(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, []);
    let localPatientAtt = await loadOfflineCollection<Record<string, PatientAttendanceRecord>>(
      OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE,
      {}
    );
    let localSchedules = await loadOfflineCollection<ScheduleMap>(OFFLINE_COLLECTION_KEYS.SCHEDULES, {});

    const touchedTherapistKeys = new Set<string>();
    let staffTouched = false;
    let patientAttTouched = false;

    // Strict chronological execution (`queue` is already sorted by `timestamp ASC`)
    for (const item of queue) {
      if (!isOnlineNow()) {
        emitStatus('offline', 'Offline Mode (Saving Locally)');
        break;
      }

      try {
        if (item.entityType === 'staff_attendance') {
          if (item.action === 'delete') {
            if (item.payload?.clearAll) {
              localStaffLogs = [];
              const res = await fetch('/api/attendance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ attendanceLogs: [], modifiedBy: item.modifiedBy || 'Offline Sync' }),
              }).catch(() => null);
              if (res && res.ok) {
                staffTouched = true;
                await updateSyncQueueItemStatus(item.id, 'synced');
                synced++;
              } else {
                throw new Error('Failed to sync cleared attendance logs');
              }
            } else {
              const fsRes = await deleteStaffAttendanceLogInFirestore(item.recordId);
              localStaffLogs = localStaffLogs.filter((l) => l.id !== item.recordId);
              if (!fsRes.ok) throw new Error(fsRes.error || 'Firestore delete failed');
              staffTouched = true;
              await updateSyncQueueItemStatus(item.id, 'synced');
              synced++;
            }
          } else {
            const logPayload = item.payload as AttendanceLog;
            const syncedLog: AttendanceLog = {
              ...logPayload,
              id: logPayload.id || item.recordId,
              syncStatus: 'synced',
              updatedAt: new Date().toISOString(),
            };
            const fsRes = await upsertStaffAttendanceLogInFirestore(syncedLog);
            if (!fsRes.ok) {
              // Verify Express server fallback reachability before failing
              const serverProbe = await fetch('/api/health').catch(() => null);
              if (!serverProbe || !serverProbe.ok) {
                throw new Error(fsRes.error || 'Cloud unreachable');
              }
            }
            localStaffLogs = mergeAttendanceLogs(localStaffLogs, [syncedLog], new Set());
            localStaffLogs = localStaffLogs.map((l) =>
              l.id === syncedLog.id ? { ...syncedLog, syncStatus: 'synced' } : l
            );
            staffTouched = true;
            await updateSyncQueueItemStatus(item.id, 'synced');
            synced++;
          }
        } else if (item.entityType === 'patient_attendance') {
          const recPayload = item.payload as PatientAttendanceRecord;
          const syncedRec: PatientAttendanceRecord = {
            ...recPayload,
            id: recPayload.id || item.recordId,
            syncStatus: 'synced',
            updatedAt: new Date().toISOString(),
          };
          const fsRes = await upsertPatientAttendanceRecordInFirestore(syncedRec);
          if (!fsRes.ok) {
            const serverProbe = await fetch('/api/health').catch(() => null);
            if (!serverProbe || !serverProbe.ok) {
              throw new Error(fsRes.error || 'Cloud unreachable');
            }
          }
          localPatientAtt = {
            ...localPatientAtt,
            [syncedRec.id]: syncedRec,
          };
          patientAttTouched = true;
          await updateSyncQueueItemStatus(item.id, 'synced');
          synced++;
        } else if (item.entityType === 'slot_schedule') {
          const tKey = item.therapistKey || item.payload?.therapistKey;
          if (tKey) {
            // Merge with latest server/Firestore schedule if available to prevent overwriting concurrent edits
            const currentSched = localSchedules[tKey];
            const updatedSched = applyQueuedSlotOperation(currentSched, item.action, item.recordId, item.payload);
            if (updatedSched) {
              const fsRes = await upsertScheduleInFirestore(tKey, updatedSched);
              if (!fsRes.ok) {
                const serverProbe = await fetch('/api/health').catch(() => null);
                if (!serverProbe || !serverProbe.ok) {
                  throw new Error(fsRes.error || 'Cloud unreachable');
                }
              }
              localSchedules = {
                ...localSchedules,
                [tKey]: updatedSched,
              };
              touchedTherapistKeys.add(tKey);
            }
          }
          await updateSyncQueueItemStatus(item.id, 'synced');
          synced++;
        }
      } catch (err) {
        failed++;
        const msg = err instanceof Error ? err.message : 'Sync failed';
        await updateSyncQueueItemStatus(item.id, 'failed', msg);
      }
    }

    // Push consolidated state to Express backend & save back to IndexedDB cleanly
    if (staffTouched) {
      await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, localStaffLogs);
      try {
        await fetch('/api/attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ attendanceLogs: localStaffLogs, modifiedBy: 'Auto Sync' }),
        });
        broadcastChannel?.postMessage({
          type: 'attendance_updated',
          data: { attendanceLogs: localStaffLogs, modifiedBy: 'Auto Sync' },
        });
      } catch {
        // Ignore if offline at tail end
      }
    }

    if (patientAttTouched) {
      await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, localPatientAtt);
      try {
        await fetch('/api/patient-attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ patientAttendance: localPatientAtt, modifiedBy: 'Auto Sync' }),
        });
        broadcastChannel?.postMessage({
          type: 'patient_attendance_updated',
          data: { patientAttendance: localPatientAtt, modifiedBy: 'Auto Sync' },
        });
      } catch {
        // Ignore
      }
    }

    if (touchedTherapistKeys.size > 0) {
      await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.SCHEDULES, localSchedules);
      try {
        await fetch('/api/schedules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ schedules: localSchedules, modifiedBy: 'Auto Sync' }),
        });
        broadcastChannel?.postMessage({
          type: 'schedules_updated',
          data: { schedules: localSchedules, modifiedBy: 'Auto Sync' },
        });
      } catch {
        // Ignore
      }
    }

    await pruneOldSyncedQueueItems(25);

    const remainingPending = await getPendingSyncQueue();
    if (!isOnlineNow()) {
      emitStatus('offline', 'Offline Mode (Saving Locally)');
    } else if (remainingPending.length === 0) {
      emitStatus('connected', 'Online (Synced)');
    } else {
      emitStatus('connected', `${remainingPending.length} pending retry`);
    }

    flushCompleteListeners.forEach((fn) => {
      try {
        fn({
          synced,
          failed,
          schedules: touchedTherapistKeys.size > 0 ? localSchedules : undefined,
          patientAttendance: patientAttTouched ? localPatientAtt : undefined,
          attendanceLogs: staffTouched ? localStaffLogs : undefined,
        });
      } catch {
        // ignore
      }
    });

    return { processed: queue.length, synced, failed };
  })();

  try {
    return await activeFlushPromise;
  } finally {
    activeFlushPromise = null;
  }
}

// ==========================================
// Offline-First Module Mutation Helpers
// ==========================================

/**
 * Offline-First Staff Attendance Mutation:
 * - Saves immediately to IndexedDB + localStorage
 * - If offline or cloud write fails, queues in Pending Sync Queue (`syncStatus: 'pending'`)
 * - If online and succeeds, marks `syncStatus: 'synced'`
 */
export async function syncStaffAttendanceMutation(params: {
  action: 'create' | 'update' | 'delete';
  log?: AttendanceLog;
  recordId: string;
  allLogs: AttendanceLog[];
  modifiedBy?: string;
  clearAll?: boolean;
}): Promise<{ synced: boolean; logs: AttendanceLog[] }> {
  const { action, log, recordId, allLogs, modifiedBy, clearAll } = params;
  const nowIso = new Date().toISOString();

  // Always save locally to IndexedDB + localStorage first
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, allLogs);
  try {
    broadcastChannel?.postMessage({
      type: 'attendance_updated',
      data: { attendanceLogs: allLogs, modifiedBy },
    });
  } catch {}

  if (!isOnlineNow()) {
    await enqueueSyncOperation({
      entityType: 'staff_attendance',
      action,
      recordId,
      payload: clearAll ? { clearAll: true } : log,
      modifiedBy,
    });
    emitStatus('offline', 'Offline Mode (Saving Locally)');
    return { synced: false, logs: allLogs };
  }

  // Online attempt: push single record to Firestore + merged list to /api/attendance
  try {
    emitStatus('syncing', 'Syncing...');
    let fsRes = { ok: true } as { ok: boolean; error?: string };
    if (action === 'delete') {
      if (!clearAll) {
        fsRes = await deleteStaffAttendanceLogInFirestore(recordId);
      }
    } else if (log) {
      fsRes = await upsertStaffAttendanceLogInFirestore({ ...log, syncStatus: 'synced', updatedAt: nowIso });
    }

    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attendanceLogs: allLogs.map((l) => (l.id === recordId ? { ...l, syncStatus: 'synced', updatedAt: nowIso } : l)),
        modifiedBy,
      }),
    });

    if (fsRes.ok && res.ok) {
      const syncedLogs = allLogs.map((l) =>
        l.id === recordId ? { ...l, syncStatus: 'synced' as const, updatedAt: nowIso } : l
      );
      await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, syncedLogs);
      emitStatus('connected', 'Online (Synced)');
      return { synced: true, logs: syncedLogs };
    }
    throw new Error(fsRes.error || 'Server returned non-OK status');
  } catch (err) {
    // Fallback cleanly to Pending Sync Queue if network dropped mid-request
    await enqueueSyncOperation({
      entityType: 'staff_attendance',
      action,
      recordId,
      payload: clearAll ? { clearAll: true } : log,
      modifiedBy,
    });
    if (!isOnlineNow()) {
      emitStatus('offline', 'Offline Mode (Saving Locally)');
    } else {
      emitStatus('connected', 'Queued for retry');
    }
    return { synced: false, logs: allLogs };
  }
}

/**
 * Offline-First Patient Attendance Mutation:
 * Handles marking single status, bulk mark present, adding extra session, removing/restoring session.
 */
export async function syncPatientAttendanceMutation(params: {
  changedRecords: PatientAttendanceRecord[];
  allRecords: Record<string, PatientAttendanceRecord>;
  auditEntry?: AuditLogEntry;
  modifiedBy?: string;
}): Promise<{ synced: boolean; records: Record<string, PatientAttendanceRecord> }> {
  const { changedRecords, allRecords, auditEntry, modifiedBy } = params;
  const nowIso = new Date().toISOString();

  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, allRecords);
  try {
    broadcastChannel?.postMessage({
      type: 'patient_attendance_updated',
      data: { patientAttendance: allRecords, auditEntry, modifiedBy },
    });
  } catch {}

  if (!isOnlineNow()) {
    for (const rec of changedRecords) {
      await enqueueSyncOperation({
        entityType: 'patient_attendance',
        action: rec.isRemoved ? 'delete' : 'update',
        recordId: rec.id,
        payload: rec,
        auditEntry,
        modifiedBy,
      });
    }
    emitStatus('offline', 'Offline Mode (Saving Locally)');
    return { synced: false, records: allRecords };
  }

  try {
    emitStatus('syncing', 'Syncing...');
    const upsertResults = await Promise.all(
      changedRecords.map((rec) =>
        upsertPatientAttendanceRecordInFirestore({ ...rec, syncStatus: 'synced', updatedAt: nowIso })
      )
    );
    const allFsOk = upsertResults.every((r) => r.ok);

    const res = await fetch('/api/patient-attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientAttendance: allRecords, auditEntry, modifiedBy }),
    });

    if (allFsOk && res.ok) {
      const syncedMap = { ...allRecords };
      for (const rec of changedRecords) {
        if (syncedMap[rec.id]) {
          syncedMap[rec.id] = { ...syncedMap[rec.id], syncStatus: 'synced', updatedAt: nowIso };
        }
      }
      await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, syncedMap);
      emitStatus('connected', 'Online (Synced)');
      return { synced: true, records: syncedMap };
    }
    throw new Error('Cloud sync deferred');
  } catch {
    for (const rec of changedRecords) {
      await enqueueSyncOperation({
        entityType: 'patient_attendance',
        action: rec.isRemoved ? 'delete' : 'update',
        recordId: rec.id,
        payload: rec,
        auditEntry,
        modifiedBy,
      });
    }
    emitStatus(isOnlineNow() ? 'connected' : 'offline', isOnlineNow() ? 'Queued for sync' : 'Offline Mode (Saving Locally)');
    return { synced: false, records: allRecords };
  }
}

/**
 * Offline-First Slot & Schedule Mutation:
 * Handles adding, editing, toggling break/off status, deleting slots, or updating therapist shift.
 */
export async function syncSlotScheduleMutation(params: {
  action: 'create' | 'update' | 'delete';
  therapistKey: string;
  recordId: string; // slot.id or `shift:${therapistKey}`
  slot?: ScheduleSlot;
  shift?: string;
  scheduleSnapshot?: TherapistSchedule;
  allSchedules: ScheduleMap;
  auditEntry?: AuditLogEntry;
  modifiedBy?: string;
}): Promise<{ synced: boolean; schedules: ScheduleMap }> {
  const { action, therapistKey, recordId, slot, shift, scheduleSnapshot, allSchedules, auditEntry, modifiedBy } =
    params;
  const nowIso = new Date().toISOString();

  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.SCHEDULES, allSchedules);
  try {
    broadcastChannel?.postMessage({
      type: 'schedules_updated',
      data: { schedules: allSchedules, auditEntry, modifiedBy },
    });
  } catch {}

  const queuePayload =
    typeof shift === 'string' && !slot
      ? { kind: 'shift_update', therapistKey, shift, scheduleSnapshot }
      : { kind: 'slot_mutation', therapistKey, slot, scheduleSnapshot };

  if (!isOnlineNow()) {
    await enqueueSyncOperation({
      entityType: 'slot_schedule',
      action,
      recordId,
      therapistKey,
      payload: queuePayload,
      auditEntry,
      modifiedBy,
    });
    emitStatus('offline', 'Offline Mode (Saving Locally)');
    return { synced: false, schedules: allSchedules };
  }

  try {
    emitStatus('syncing', 'Syncing...');
    const targetSched = scheduleSnapshot || allSchedules[therapistKey];
    const fsRes = targetSched
      ? await upsertScheduleInFirestore(therapistKey, targetSched)
      : { ok: true };

    const res = await fetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schedules: allSchedules, auditEntry, modifiedBy }),
    });

    if (fsRes.ok && res.ok) {
      // Mark slot synced cleanly in local IndexedDB
      const nextSchedules = { ...allSchedules };
      if (nextSchedules[therapistKey]) {
        nextSchedules[therapistKey] = {
          ...nextSchedules[therapistKey],
          slots: (nextSchedules[therapistKey].slots || []).map((s) =>
            s.id === recordId ? { ...s, syncStatus: 'synced', updatedAt: nowIso } : s
          ),
        };
      }
      await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.SCHEDULES, nextSchedules);
      emitStatus('connected', 'Online (Synced)');
      return { synced: true, schedules: nextSchedules };
    }
    throw new Error('Schedule cloud write failed');
  } catch {
    await enqueueSyncOperation({
      entityType: 'slot_schedule',
      action,
      recordId,
      therapistKey,
      payload: queuePayload,
      auditEntry,
      modifiedBy,
    });
    emitStatus(isOnlineNow() ? 'connected' : 'offline', isOnlineNow() ? 'Queued for sync' : 'Offline Mode (Saving Locally)');
    return { synced: false, schedules: allSchedules };
  }
}

// ==========================================
// Legacy / Bulk Push Helpers (Kept Compatible)
// ==========================================

export async function pushSchedulesToServer(
  schedules: ScheduleMap,
  auditEntry?: AuditLogEntry,
  modifiedBy?: string,
  deletedKey?: string
) {
  const payload = { schedules, auditEntry, modifiedBy, deletedKey };
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.SCHEDULES, schedules);

  try {
    broadcastChannel?.postMessage({ type: 'schedules_updated', data: payload });
  } catch {}

  if (!isOnlineNow()) {
    emitStatus('offline', 'Offline Mode (Saving Locally)');
    return false;
  }

  if (deletedKey) {
    deleteScheduleFromFirestore(deletedKey).catch((err) => {
      console.warn('[Firestore] Async schedule delete error:', err);
    });
  }

  saveSchedulesToFirestore(schedules).catch((err) => {
    console.warn('[Firestore] Async schedule write error:', err);
  });

  try {
    const res = await fetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server schedule sync fallback to local:', err);
    return false;
  }
}

export async function pushPatientAttendanceToServer(
  patientAttendance: Record<string, PatientAttendanceRecord>,
  auditEntry?: AuditLogEntry,
  modifiedBy?: string
) {
  const payload = { patientAttendance, auditEntry, modifiedBy };
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, patientAttendance);

  try {
    broadcastChannel?.postMessage({ type: 'patient_attendance_updated', data: payload });
  } catch {}

  if (!isOnlineNow()) {
    emitStatus('offline', 'Offline Mode (Saving Locally)');
    return false;
  }

  savePatientAttendanceToFirestore(patientAttendance).catch((err) => {
    console.warn('[Firestore] Async patient attendance write error:', err);
  });

  try {
    const res = await fetch('/api/patient-attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server patient attendance sync fallback to local:', err);
    return false;
  }
}

export async function pushAuditLogToServer(auditEntry: AuditLogEntry) {
  try {
    broadcastChannel?.postMessage({ type: 'audit_log_updated', data: auditEntry });
  } catch {}
  if (!isOnlineNow()) return false;

  try {
    const res = await fetch('/api/audit-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auditEntry }),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server audit log sync fallback to local:', err);
    return false;
  }
}

export async function pushUsersToServer(
  users: Record<string, UserAccount>,
  auditEntry?: AuditLogEntry,
  modifiedBy?: string,
  deletedUsername?: string
) {
  const payload = { users, auditEntry, modifiedBy, deletedUsername };
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.USERS, users);

  try {
    broadcastChannel?.postMessage({ type: 'users_updated', data: payload });
  } catch {}

  if (!isOnlineNow()) return false;

  if (deletedUsername) {
    deleteUserFromFirestore(deletedUsername).catch((err) => {
      console.warn('[Firestore] Async user delete error:', err);
    });
  }

  saveUsersToFirestore(users).catch((err) => {
    console.warn('[Firestore] Async users write error:', err);
  });

  try {
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server user sync fallback to local:', err);
    return false;
  }
}

export async function pushAttendanceToServer(
  attendanceLogs: AttendanceLog[],
  modifiedBy?: string
) {
  const payload = { attendanceLogs, modifiedBy };
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, attendanceLogs);

  try {
    broadcastChannel?.postMessage({ type: 'attendance_updated', data: payload });
  } catch {}

  if (!isOnlineNow()) {
    emitStatus('offline', 'Offline Mode (Saving Locally)');
    return false;
  }

  saveStaffAttendanceToFirestore(attendanceLogs).catch((err) => {
    console.warn('[Firestore] Async staff attendance write error:', err);
  });

  try {
    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server attendance sync fallback to local:', err);
    return false;
  }
}

export async function pushMessagesToServer(
  messages: any[],
  newMessage?: any,
  modifiedBy?: string
) {
  const payload = { messages, newMessage, modifiedBy };
  try {
    broadcastChannel?.postMessage({ type: 'messages_updated', data: payload });
  } catch {}
  if (!isOnlineNow()) return false;

  try {
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server messages sync fallback to local:', err);
    return false;
  }
}

export async function pushDocumentsToServer(
  documents: any[],
  newDocument?: any,
  deletedDocId?: string,
  modifiedBy?: string
) {
  const payload = { documents, newDocument, deletedDocId, modifiedBy };
  try {
    broadcastChannel?.postMessage({ type: 'documents_updated', data: payload });
  } catch {}
  if (!isOnlineNow()) return false;

  try {
    const res = await fetch('/api/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server documents sync fallback to local:', err);
    return false;
  }
}

export async function pushWaitlistToServer(
  waitlist: WaitlistEntry[],
  auditEntry?: AuditLogEntry,
  modifiedBy?: string
) {
  const payload = { waitlist, auditEntry, modifiedBy };
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.WAITLIST, waitlist);

  try {
    broadcastChannel?.postMessage({ type: 'waitlist_updated', data: payload });
  } catch {}
  if (!isOnlineNow()) return false;

  saveWaitlistToFirestore(waitlist).catch((err) => {
    console.warn('[Firestore] Async waitlist write error:', err);
  });

  try {
    const res = await fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server waitlist sync fallback to local:', err);
    return false;
  }
}

export async function pushReceiptsToServer(
  receipts: DualReceiptRecord[],
  clientProfiles?: Record<string, ClientProfile>,
  auditEntry?: AuditLogEntry,
  modifiedBy?: string,
  deletedReceiptId?: string
) {
  const payload = { receipts, clientProfiles, auditEntry, modifiedBy };
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.RECEIPTS, receipts);
  if (clientProfiles) {
    await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.CLIENT_PROFILES, clientProfiles);
  }

  try {
    broadcastChannel?.postMessage({ type: 'receipts_updated', data: payload });
  } catch {}
  if (!isOnlineNow()) return false;

  if (deletedReceiptId) {
    deleteReceiptFromFirestore(deletedReceiptId).catch(() => {});
  }
  saveReceiptsToFirestore(receipts).catch(() => {});
  if (clientProfiles) {
    saveClientProfilesToFirestore(clientProfiles).catch(() => {});
  }

  try {
    const res = await fetch('/api/receipts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Realtime] Server receipts sync fallback to local:', err);
    return false;
  }
}

export async function pushClientProfilesToServer(
  clientProfiles: Record<string, ClientProfile>,
  modifiedBy?: string
) {
  const payload = { clientProfiles, modifiedBy };
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.CLIENT_PROFILES, clientProfiles);

  try {
    broadcastChannel?.postMessage({ type: 'client_profiles_updated', data: payload });
  } catch {}
  if (!isOnlineNow()) return false;

  saveClientProfilesToFirestore(clientProfiles).catch(() => {});

  try {
    const res = await fetch('/api/client-profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pushAnnouncementsToServer(
  announcements: ClinicAnnouncement[],
  modifiedBy?: string,
  deletedAnnouncementId?: string
) {
  const payload = { announcements, modifiedBy };
  await saveOfflineCollection(OFFLINE_COLLECTION_KEYS.ANNOUNCEMENTS, announcements);

  try {
    broadcastChannel?.postMessage({ type: 'announcements_updated', data: payload });
  } catch {}
  if (!isOnlineNow()) return false;

  if (deletedAnnouncementId) {
    deleteAnnouncementFromFirestore(deletedAnnouncementId).catch(() => {});
  }
  saveAnnouncementsToFirestore(announcements).catch(() => {});

  try {
    const res = await fetch('/api/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Fetch initial data from server or Firestore Cloud Database (preserving pending offline records)
export async function fetchServerClinicData(): Promise<{
  schedules: ScheduleMap | null;
  users: Record<string, UserAccount> | null;
  attendanceLogs: AttendanceLog[] | null;
  patientAttendance: Record<string, PatientAttendanceRecord> | null;
  auditLogs: AuditLogEntry[] | null;
  messages?: any[];
  documents?: any[];
  waitlist?: WaitlistEntry[];
  receipts?: DualReceiptRecord[];
  clientProfiles?: Record<string, ClientProfile>;
  announcements?: ClinicAnnouncement[];
  lastUpdated: string;
  lastModifiedBy?: string;
} | null> {
  if (!isOnlineNow()) {
    const [localSched, localUsers, localAtt, localPatAtt, localWl, localReceipts, localProfiles, localAnn] =
      await Promise.all([
        loadOfflineCollection<ScheduleMap | null>(OFFLINE_COLLECTION_KEYS.SCHEDULES, null),
        loadOfflineCollection<Record<string, UserAccount> | null>(OFFLINE_COLLECTION_KEYS.USERS, null),
        loadOfflineCollection<AttendanceLog[] | null>(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, null),
        loadOfflineCollection<Record<string, PatientAttendanceRecord> | null>(
          OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE,
          null
        ),
        loadOfflineCollection<WaitlistEntry[]>(OFFLINE_COLLECTION_KEYS.WAITLIST, []),
        loadOfflineCollection<DualReceiptRecord[]>(OFFLINE_COLLECTION_KEYS.RECEIPTS, []),
        loadOfflineCollection<Record<string, ClientProfile>>(OFFLINE_COLLECTION_KEYS.CLIENT_PROFILES, {}),
        loadOfflineCollection<ClinicAnnouncement[]>(OFFLINE_COLLECTION_KEYS.ANNOUNCEMENTS, []),
      ]);
    return {
      schedules: localSched,
      users: localUsers,
      attendanceLogs: localAtt,
      patientAttendance: localPatAtt,
      auditLogs: null,
      waitlist: localWl,
      receipts: localReceipts,
      clientProfiles: localProfiles,
      announcements: localAnn,
      lastUpdated: new Date().toISOString(),
      lastModifiedBy: 'Offline Storage (IndexedDB)',
    };
  }

  let serverResult: any = null;
  try {
    const res = await fetch('/api/clinic-data');
    if (res.ok) {
      serverResult = await res.json();
    }
  } catch {
    // Network or server error
  }

  try {
    const hasSchedules = serverResult?.schedules && Object.keys(serverResult.schedules).length > 0;
    const hasUsers = serverResult?.users && Object.keys(serverResult.users).length > 0;
    const hasWaitlist = serverResult?.waitlist && serverResult.waitlist.length > 0;
    const hasPatientAtt = serverResult?.patientAttendance && Object.keys(serverResult.patientAttendance).length > 0;
    const hasStaffAtt = serverResult?.attendanceLogs && serverResult.attendanceLogs.length > 0;
    const hasReceipts = serverResult?.receipts && serverResult.receipts.length > 0;
    const hasProfiles = serverResult?.clientProfiles && Object.keys(serverResult.clientProfiles).length > 0;
    const hasAnnouncements = serverResult?.announcements && serverResult.announcements.length > 0;

    const [
      fsSchedules,
      fsUsers,
      fsWaitlist,
      fsPatientAtt,
      fsStaffAtt,
      fsReceipts,
      fsProfiles,
      fsAnnouncements,
    ] = await Promise.all([
      !hasSchedules ? fetchSchedulesFromFirestore() : Promise.resolve(null),
      !hasUsers ? fetchUsersFromFirestore() : Promise.resolve(null),
      !hasWaitlist ? fetchWaitlistFromFirestore() : Promise.resolve(null),
      !hasPatientAtt ? fetchPatientAttendanceFromFirestore() : Promise.resolve(null),
      !hasStaffAtt ? fetchStaffAttendanceFromFirestore() : Promise.resolve(null),
      !hasReceipts ? fetchReceiptsFromFirestore() : Promise.resolve(null),
      !hasProfiles ? fetchClientProfilesFromFirestore() : Promise.resolve(null),
      !hasAnnouncements ? fetchAnnouncementsFromFirestore() : Promise.resolve(null),
    ]);

    const pendingIds = getPendingRecordIdsSnapshot();
    const localSched = await loadOfflineCollection<ScheduleMap>(OFFLINE_COLLECTION_KEYS.SCHEDULES, {});
    const localPatAtt = await loadOfflineCollection<Record<string, PatientAttendanceRecord>>(
      OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE,
      {}
    );
    const localAtt = await loadOfflineCollection<AttendanceLog[]>(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, []);

    const incomingSchedules = (serverResult?.schedules || fsSchedules) as ScheduleMap | null;
    const incomingPatAtt = (serverResult?.patientAttendance || fsPatientAtt) as Record<
      string,
      PatientAttendanceRecord
    > | null;
    const incomingStaffAtt = (serverResult?.attendanceLogs || fsStaffAtt) as AttendanceLog[] | null;

    return {
      schedules: incomingSchedules
        ? mergeSchedulesPreservingPending(localSched, incomingSchedules, pendingIds)
        : Object.keys(localSched).length > 0
        ? localSched
        : null,
      users: serverResult?.users || (fsUsers as any) || null,
      attendanceLogs: incomingStaffAtt
        ? mergeAttendanceLogs(localAtt, incomingStaffAtt, pendingIds)
        : localAtt.length > 0
        ? localAtt
        : null,
      patientAttendance: incomingPatAtt
        ? mergePatientAttendanceRecords(localPatAtt, incomingPatAtt, pendingIds)
        : Object.keys(localPatAtt).length > 0
        ? localPatAtt
        : null,
      auditLogs: serverResult?.auditLogs || null,
      messages: serverResult?.messages || [],
      documents: serverResult?.documents || [],
      waitlist: serverResult?.waitlist || (fsWaitlist as any) || [],
      receipts: (hasReceipts ? serverResult.receipts : fsReceipts) || [],
      clientProfiles: (hasProfiles ? serverResult.clientProfiles : fsProfiles) || {},
      announcements: (hasAnnouncements ? serverResult.announcements : fsAnnouncements) || [],
      lastUpdated: serverResult?.lastUpdated || new Date().toISOString(),
      lastModifiedBy: serverResult?.lastModifiedBy || 'Firestore Cloud',
    };
  } catch (fsErr) {
    console.warn('[Firestore] Initial fetch fallback:', fsErr);
  }

  return serverResult;
}
