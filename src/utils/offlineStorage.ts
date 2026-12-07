import {
  AttendanceLog,
  AuditLogEntry,
  PatientAttendanceRecord,
  RecordSyncStatus,
  ScheduleMap,
  ScheduleSlot,
  SyncQueueAction,
  SyncQueueEntityType,
  SyncQueueItem,
  TherapistSchedule,
} from '../types';

const IDB_NAME = 'TherapyHubOfflineDB';
const IDB_VERSION = 1;
const STORE_COLLECTIONS = 'clinicCollections';
const STORE_SYNC_QUEUE = 'pendingSyncQueue';
const LS_QUEUE_FALLBACK_KEY = 'therapy_hub_pending_sync_queue_v1';
const LS_COLLECTION_PREFIX = 'therapy_hub_idb_col_v1_';

export const OFFLINE_COLLECTION_KEYS = {
  SCHEDULES: 'therapy_hub_schedules_v1',
  PATIENT_ATTENDANCE: 'therapy_hub_patient_attendance_v1',
  STAFF_ATTENDANCE: 'geofence_logs_v2',
  GEOFENCE_CONFIG: 'geofence_config_v2',
  USERS: 'therapy_hub_users_v1',
  WAITLIST: 'therapy_hub_waitlist_v1',
  RECEIPTS: 'therapy_hub_receipts_records_v1',
  CLIENT_PROFILES: 'therapy_hub_client_profiles_v1',
  ANNOUNCEMENTS: 'therapy_hub_announcements_v1',
} as const;

/**
 * Generates a RFC4122 v4 UUID on the client side before saving or syncing
 * so offline & multi-device mutations never collide or duplicate.
 */
export function generateUUID(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  } catch {
    // Fallback below
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ==========================================
// In-Memory Cache + Event Subscribers
// ==========================================
type QueueListener = (pendingCount: number, queue: SyncQueueItem[]) => void;
const queueListeners = new Set<QueueListener>();
let cachedPendingIds = new Set<string>();
let cachedPendingCount = 0;
let cachedQueueSnapshot: SyncQueueItem[] = [];

export function getPendingRecordIdsSnapshot(): Set<string> {
  return new Set(cachedPendingIds);
}

export function getCachedPendingCount(): number {
  return cachedPendingCount;
}

export function getCachedQueueSnapshot(): SyncQueueItem[] {
  return cachedQueueSnapshot;
}

export function onSyncQueueChanged(listener: QueueListener): () => void {
  queueListeners.add(listener);
  // Immediately provide current snapshot if hydrated
  listener(cachedPendingCount, cachedQueueSnapshot);
  return () => {
    queueListeners.delete(listener);
  };
}

function updateCachedQueueState(allItems: SyncQueueItem[]) {
  const sorted = [...allItems].sort((a, b) => a.timestamp - b.timestamp);
  cachedQueueSnapshot = sorted;
  const pendingItems = sorted.filter((i) => i.syncStatus === 'pending' || i.syncStatus === 'failed');
  cachedPendingCount = pendingItems.length;
  cachedPendingIds = new Set(pendingItems.map((i) => i.recordId));

  queueListeners.forEach((fn) => {
    try {
      fn(cachedPendingCount, sorted);
    } catch {
      // Ignore subscriber UI error
    }
  });
}

// ==========================================
// IndexedDB Engine with localStorage Fallback
// ==========================================
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openOfflineDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_COLLECTIONS)) {
          db.createObjectStore(STORE_COLLECTIONS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
          const queueStore = db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'id' });
          queueStore.createIndex('timestamp', 'timestamp', { unique: false });
          queueStore.createIndex('syncStatus', 'syncStatus', { unique: false });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        console.warn('[OfflineStorage] IndexedDB open failed, falling back to localStorage.');
        resolve(null);
      };

      request.onblocked = () => {
        resolve(null);
      };
    } catch (err) {
      console.warn('[OfflineStorage] IndexedDB unavailable, using localStorage fallback:', err);
      resolve(null);
    }
  });

  return dbPromise;
}

function lsRead<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function lsWrite(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota full or unavailable
  }
}

// ==========================================
// Offline Collection Persistence
// ==========================================
export async function saveOfflineCollection<T>(key: string, data: T): Promise<void> {
  // Always mirror to localStorage synchronously for fast instant startup
  lsWrite(key, data);

  const db = await openOfflineDatabase();
  if (!db) {
    lsWrite(`${LS_COLLECTION_PREFIX}${key}`, { key, data, updatedAt: Date.now() });
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_COLLECTIONS, 'readwrite');
      const store = tx.objectStore(STORE_COLLECTIONS);
      store.put({ key, data, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        lsWrite(`${LS_COLLECTION_PREFIX}${key}`, { key, data, updatedAt: Date.now() });
        resolve();
      };
    } catch {
      lsWrite(`${LS_COLLECTION_PREFIX}${key}`, { key, data, updatedAt: Date.now() });
      resolve();
    }
  });
}

export async function loadOfflineCollection<T>(key: string, fallbackValue: T): Promise<T> {
  const db = await openOfflineDatabase();
  if (!db) {
    const mirror = lsRead<{ data?: T } | null>(`${LS_COLLECTION_PREFIX}${key}`, null);
    if (mirror && mirror.data !== undefined) return mirror.data;
    return lsRead<T>(key, fallbackValue);
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_COLLECTIONS, 'readonly');
      const store = tx.objectStore(STORE_COLLECTIONS);
      const req = store.get(key);
      req.onsuccess = () => {
        const result = req.result as { key: string; data: T } | undefined;
        if (result && result.data !== undefined) {
          resolve(result.data);
        } else {
          // Fall back to existing localStorage data if IndexedDB hasn't been seeded yet
          resolve(lsRead<T>(key, fallbackValue));
        }
      };
      req.onerror = () => resolve(lsRead<T>(key, fallbackValue));
    } catch {
      resolve(lsRead<T>(key, fallbackValue));
    }
  });
}

// ==========================================
// Pending Sync Queue Operations
// ==========================================
export async function getAllSyncQueue(): Promise<SyncQueueItem[]> {
  const db = await openOfflineDatabase();
  if (!db) {
    const list = lsRead<SyncQueueItem[]>(LS_QUEUE_FALLBACK_KEY, []);
    const sorted = Array.isArray(list) ? [...list].sort((a, b) => a.timestamp - b.timestamp) : [];
    updateCachedQueueState(sorted);
    return sorted;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SYNC_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_SYNC_QUEUE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as SyncQueueItem[]) : [];
        const sorted = items.sort((a, b) => a.timestamp - b.timestamp);
        updateCachedQueueState(sorted);
        resolve(sorted);
      };
      req.onerror = () => {
        const list = lsRead<SyncQueueItem[]>(LS_QUEUE_FALLBACK_KEY, []);
        updateCachedQueueState(list);
        resolve(list);
      };
    } catch {
      const list = lsRead<SyncQueueItem[]>(LS_QUEUE_FALLBACK_KEY, []);
      updateCachedQueueState(list);
      resolve(list);
    }
  });
}

export async function getPendingSyncQueue(): Promise<SyncQueueItem[]> {
  const all = await getAllSyncQueue();
  return all
    .filter((item) => item.syncStatus === 'pending' || item.syncStatus === 'failed')
    .sort((a, b) => a.timestamp - b.timestamp);
}

export async function getPendingSyncCount(): Promise<number> {
  const pending = await getPendingSyncQueue();
  return pending.length;
}

async function putSyncQueueItem(item: SyncQueueItem): Promise<void> {
  const db = await openOfflineDatabase();
  if (!db) {
    const existing = lsRead<SyncQueueItem[]>(LS_QUEUE_FALLBACK_KEY, []);
    const idx = existing.findIndex((x) => x.id === item.id);
    if (idx >= 0) existing[idx] = item;
    else existing.push(item);
    lsWrite(LS_QUEUE_FALLBACK_KEY, existing);
    updateCachedQueueState(existing);
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SYNC_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_SYNC_QUEUE);
      store.put(item);
      tx.oncomplete = async () => {
        await getAllSyncQueue();
        resolve();
      };
      tx.onerror = () => {
        const existing = lsRead<SyncQueueItem[]>(LS_QUEUE_FALLBACK_KEY, []);
        const idx = existing.findIndex((x) => x.id === item.id);
        if (idx >= 0) existing[idx] = item;
        else existing.push(item);
        lsWrite(LS_QUEUE_FALLBACK_KEY, existing);
        updateCachedQueueState(existing);
        resolve();
      };
    } catch {
      resolve();
    }
  });
}

export interface EnqueueOperationInput {
  id?: string;
  entityType: SyncQueueEntityType;
  action: SyncQueueAction;
  recordId: string;
  therapistKey?: string;
  payload: any;
  auditEntry?: AuditLogEntry;
  modifiedBy?: string;
  timestamp?: number;
}

/**
 * Adds a record mutation to the Pending Sync Queue with a client-generated UUID,
 * timestamp, and `syncStatus: 'pending'`.
 */
export async function enqueueSyncOperation(input: EnqueueOperationInput): Promise<SyncQueueItem> {
  const now = input.timestamp || Date.now();
  const item: SyncQueueItem = {
    id: input.id || generateUUID(),
    entityType: input.entityType,
    action: input.action,
    recordId: input.recordId,
    therapistKey: input.therapistKey,
    payload: input.payload,
    auditEntry: input.auditEntry,
    modifiedBy: input.modifiedBy,
    timestamp: now,
    createdAtIso: new Date(now).toISOString(),
    syncStatus: 'pending',
    retryCount: 0,
  };

  // Immediately update in-memory cache synchronously before awaiting IDB
  updateCachedQueueState([...cachedQueueSnapshot.filter((x) => x.id !== item.id), item]);

  await putSyncQueueItem(item);
  return item;
}

export async function updateSyncQueueItemStatus(
  id: string,
  syncStatus: RecordSyncStatus,
  lastError?: string
): Promise<void> {
  const all = await getAllSyncQueue();
  const target = all.find((i) => i.id === id);
  if (!target) return;

  const updated: SyncQueueItem = {
    ...target,
    syncStatus,
    retryCount: syncStatus === 'failed' ? (target.retryCount || 0) + 1 : target.retryCount,
    syncedAtIso: syncStatus === 'synced' ? new Date().toISOString() : target.syncedAtIso,
    lastError: syncStatus === 'synced' ? undefined : lastError,
  };

  await putSyncQueueItem(updated);
}

export async function pruneOldSyncedQueueItems(maxKeep = 25): Promise<void> {
  const all = await getAllSyncQueue();
  const synced = all.filter((i) => i.syncStatus === 'synced').sort((a, b) => a.timestamp - b.timestamp);
  if (synced.length <= maxKeep) return;

  const toDeleteIds = new Set(synced.slice(0, synced.length - maxKeep).map((i) => i.id));
  const db = await openOfflineDatabase();
  if (!db) {
    const remaining = all.filter((i) => !toDeleteIds.has(i.id));
    lsWrite(LS_QUEUE_FALLBACK_KEY, remaining);
    updateCachedQueueState(remaining);
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_SYNC_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_SYNC_QUEUE);
      toDeleteIds.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  await getAllSyncQueue();
}

// Hydrate initial pending queue cache on module load
if (typeof window !== 'undefined') {
  getAllSyncQueue().catch(() => {});
}

// ==========================================
// Conflict-Free Merge & Deduplication Helpers
// ==========================================

/**
 * Deduplicates and merges Staff AttendanceLogs by UUID/id.
 * Local records whose IDs are in the pending sync queue always take precedence
 * so incoming stale cloud snapshots never overwrite unsynced offline punches.
 */
export function mergeAttendanceLogs(
  localLogs: AttendanceLog[],
  incomingLogs: AttendanceLog[],
  pendingIds: Set<string> = cachedPendingIds
): AttendanceLog[] {
  const byId = new Map<string, AttendanceLog>();

  for (const log of incomingLogs || []) {
    if (!log || !log.id) continue;
    byId.set(log.id, { ...log, syncStatus: log.syncStatus || 'synced' });
  }

  for (const log of localLogs || []) {
    if (!log || !log.id) continue;
    const existing = byId.get(log.id);
    if (!existing) {
      byId.set(log.id, log);
    } else if (pendingIds.has(log.id) || log.syncStatus === 'pending') {
      // Unsynced local mutation wins over cloud snapshot
      byId.set(log.id, { ...log, syncStatus: 'pending' });
    } else if (log.updatedAt && existing.updatedAt && log.updatedAt > existing.updatedAt) {
      byId.set(log.id, log);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const dateCompare = (b.date || '').localeCompare(a.date || '');
    if (dateCompare !== 0) return dateCompare;
    return (b.time || '').localeCompare(a.time || '');
  });
}

/**
 * Merges PatientAttendanceRecord dictionaries keyed by deterministic/UUID id,
 * preserving any unsynced local pending records.
 */
export function mergePatientAttendanceRecords(
  localMap: Record<string, PatientAttendanceRecord>,
  incomingMap: Record<string, PatientAttendanceRecord>,
  pendingIds: Set<string> = cachedPendingIds
): Record<string, PatientAttendanceRecord> {
  const merged: Record<string, PatientAttendanceRecord> = {};

  for (const [id, rec] of Object.entries(incomingMap || {})) {
    if (!rec || typeof rec !== 'object') continue;
    merged[id] = { ...rec, id: rec.id || id, syncStatus: rec.syncStatus || 'synced' };
  }

  for (const [id, rec] of Object.entries(localMap || {})) {
    if (!rec || typeof rec !== 'object') continue;
    const existing = merged[id];
    if (!existing || pendingIds.has(id) || rec.syncStatus === 'pending') {
      merged[id] = {
        ...rec,
        id: rec.id || id,
        syncStatus: pendingIds.has(id) ? 'pending' : rec.syncStatus || 'synced',
      };
    } else if (rec.updatedAt && existing.updatedAt && rec.updatedAt > existing.updatedAt) {
      merged[id] = rec;
    }
  }

  return merged;
}

/**
 * Merges ScheduleMap dictionaries while deduplicating each therapist's slots by `slot.id`
 * and preserving any slots that have pending offline mutations.
 */
export function mergeSchedulesPreservingPending(
  localSchedules: ScheduleMap,
  incomingSchedules: ScheduleMap,
  pendingIds: Set<string> = cachedPendingIds
): ScheduleMap {
  const merged: ScheduleMap = {};
  const allKeys = new Set([
    ...Object.keys(incomingSchedules || {}),
    ...Object.keys(localSchedules || {}),
  ]);

  for (const key of allKeys) {
    const inc = incomingSchedules?.[key];
    const loc = localSchedules?.[key];

    if (!inc && loc) {
      merged[key] = loc;
      continue;
    }
    if (inc && !loc) {
      merged[key] = inc;
      continue;
    }
    if (!inc || !loc) continue;

    // Check if there's a shift-level pending mutation
    const shiftPending = pendingIds.has(`shift:${key}`);
    const slotMap = new Map<string, ScheduleSlot>();

    for (const slot of inc.slots || []) {
      if (!slot) continue;
      const slotId = slot.id || generateUUID();
      slotMap.set(slotId, { ...slot, id: slotId, syncStatus: slot.syncStatus || 'synced' });
    }

    for (const slot of loc.slots || []) {
      if (!slot) continue;
      const slotId = slot.id || generateUUID();
      const isPendingSlot = pendingIds.has(slotId) || slot.syncStatus === 'pending';
      const existing = slotMap.get(slotId);

      if (!existing && isPendingSlot) {
        slotMap.set(slotId, { ...slot, id: slotId, syncStatus: 'pending' });
      } else if (existing && isPendingSlot) {
        slotMap.set(slotId, { ...slot, id: slotId, syncStatus: 'pending' });
      } else if (existing && slot.updatedAt && existing.updatedAt && slot.updatedAt > existing.updatedAt) {
        slotMap.set(slotId, slot);
      }
    }

    merged[key] = {
      ...inc,
      shift: shiftPending ? loc.shift : inc.shift || loc.shift,
      slots: Array.from(slotMap.values()),
    };
  }

  return merged;
}

/**
 * Applies a queued slot operation idempotently onto a TherapistSchedule (using UUID slot.id)
 * to guarantee zero duplicates during offline->online conflict resolution.
 */
export function applyQueuedSlotOperation(
  schedule: TherapistSchedule | undefined,
  action: SyncQueueAction,
  recordId: string,
  payload: any
): TherapistSchedule | null {
  if (!schedule && !payload?.scheduleSnapshot) return null;
  const base: TherapistSchedule = schedule
    ? { ...schedule, slots: [...(schedule.slots || [])] }
    : { ...payload.scheduleSnapshot, slots: [...(payload.scheduleSnapshot.slots || [])] };

  if (payload?.kind === 'shift_update' && typeof payload.shift === 'string') {
    base.shift = payload.shift;
    return base;
  }

  if (action === 'delete') {
    base.slots = base.slots.filter((s) => s.id !== recordId);
    return base;
  }

  const slotData: ScheduleSlot | undefined = payload?.slot;
  if (!slotData) {
    return base;
  }

  const syncedSlot: ScheduleSlot = {
    ...slotData,
    id: slotData.id || recordId,
    syncStatus: 'synced',
    updatedAt: new Date().toISOString(),
  };

  const existingIdx = base.slots.findIndex((s) => s.id === syncedSlot.id);
  if (existingIdx >= 0) {
    base.slots[existingIdx] = syncedSlot;
  } else {
    base.slots.push(syncedSlot);
  }

  // Deduplicate by id as extra safeguard
  const seen = new Set<string>();
  base.slots = base.slots.filter((s) => {
    if (!s || !s.id || seen.has(s.id)) return false;
    seen.add(s.id);
    return true;
  });

  return base;
}
