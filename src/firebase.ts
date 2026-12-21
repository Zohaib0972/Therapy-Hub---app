import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AttendanceLog,
  ClientProfile,
  ClinicAnnouncement,
  DualReceiptRecord,
  PatientAttendanceRecord,
  TherapistSchedule,
} from './types';

export const app =
  getApps().length > 0
    ? getApp()
    : initializeApp({
        apiKey: firebaseConfig.apiKey,
        authDomain: firebaseConfig.authDomain,
        projectId: firebaseConfig.projectId,
        storageBucket: firebaseConfig.storageBucket,
        messagingSenderId: firebaseConfig.messagingSenderId,
        appId: firebaseConfig.appId,
      });

function createFirestoreInstance(): Firestore {
  try {
    const settings = {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    };
    return firebaseConfig.firestoreDatabaseId
      ? initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    return firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  }
}

export const db: Firestore = createFirestoreInstance();

export interface CloudWriteResult {
  ok: boolean;
  error?: string;
  queued?: boolean;
}

const PENDING_QUEUE_KEY = 'th_firestore_pending_queue_v1';

interface PendingOp {
  type: 'set' | 'delete';
  col: string;
  id: string;
  data?: Record<string, any>;
  queuedAt: string;
}

function isNetworkOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function readQueue(): PendingOp[] {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as PendingOp[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: PendingOp[]): void {
  try {
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(queue.slice(-200)));
  } catch {
    // ignore storage quota errors
  }
}

function enqueueOp(op: PendingOp): void {
  const queue = readQueue().filter((item) => !(item.col === op.col && item.id === op.id && op.type === 'delete'));
  queue.push(op);
  writeQueue(queue);
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

function logFirestoreFailure(operationType: string, path: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  console.warn('[Firestore]', JSON.stringify({ error: msg, operationType, path, projectId: firebaseConfig.projectId }));
  return msg;
}

async function setDocWithQueue(col: string, id: string, payload: Record<string, any>): Promise<CloudWriteResult> {
  const clean = stripUndefined({
    ...payload,
    updatedAt: payload.updatedAt || new Date().toISOString(),
  });

  if (isNetworkOffline()) {
    enqueueOp({ type: 'set', col, id, data: clean, queuedAt: new Date().toISOString() });
    return { ok: false, queued: true, error: 'Device is offline (queued for sync)' };
  }

  try {
    await setDoc(doc(db, col, id), clean, { merge: true });
    return { ok: true };
  } catch (err) {
    enqueueOp({ type: 'set', col, id, data: clean, queuedAt: new Date().toISOString() });
    return { ok: false, queued: true, error: logFirestoreFailure('write', `${col}/${id}`, err) };
  }
}

async function deleteDocWithQueue(col: string, id: string): Promise<CloudWriteResult> {
  if (!id) return { ok: true };

  if (isNetworkOffline()) {
    enqueueOp({ type: 'delete', col, id, queuedAt: new Date().toISOString() });
    return { ok: false, queued: true, error: 'Device is offline (delete queued)' };
  }

  try {
    await deleteDoc(doc(db, col, id));
    return { ok: true };
  } catch (err) {
    enqueueOp({ type: 'delete', col, id, queuedAt: new Date().toISOString() });
    return { ok: false, queued: true, error: logFirestoreFailure('delete', `${col}/${id}`, err) };
  }
}

export async function flushPendingCloudSync(): Promise<number> {
  if (isNetworkOffline()) return 0;
  const queue = readQueue();
  if (queue.length === 0) return 0;

  const remaining: PendingOp[] = [];
  let flushed = 0;

  for (const op of queue) {
    try {
      if (op.type === 'delete') {
        await deleteDoc(doc(db, op.col, op.id));
      } else if (op.data) {
        await setDoc(doc(db, op.col, op.id), op.data, { merge: true });
      }
      flushed += 1;
    } catch {
      remaining.push(op);
    }
  }

  writeQueue(remaining);
  return flushed;
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (isNetworkOffline()) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    await flushPendingCloudSync();
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return false;
    }
    return true;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushPendingCloudSync().catch(() => {});
  });
}

testFirestoreConnection().catch(() => {});

// ==========================================
// Schedules & Slots Cloud Sync
// ==========================================
export async function upsertScheduleInFirestore(
  therapistKey: string,
  sched: TherapistSchedule
): Promise<CloudWriteResult> {
  if (!therapistKey || !sched || typeof sched !== 'object') {
    return { ok: false, error: 'Invalid schedule payload' };
  }
  return setDocWithQueue('schedules', therapistKey, {
    ...sched,
    title: sched.title || therapistKey,
    slots: (sched.slots || []).map((s) => ({ ...s, syncStatus: 'synced' })),
    updatedAt: new Date().toISOString(),
  });
}

export async function saveSchedulesToFirestore(schedules: Record<string, any>): Promise<CloudWriteResult> {
  if (!schedules || typeof schedules !== 'object') return { ok: true };
  const results = await Promise.all(
    Object.entries(schedules).map(([key, sched]) =>
      sched && typeof sched === 'object' ? upsertScheduleInFirestore(key, sched) : Promise.resolve({ ok: true })
    )
  );
  const failed = results.find((r) => !r.ok);
  return failed || { ok: true };
}

export async function fetchSchedulesFromFirestore(): Promise<Record<string, any> | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'schedules'));
    const map: Record<string, any> = {};
    snap.forEach((d) => {
      map[d.id] = d.data();
    });
    return map;
  } catch (err) {
    console.warn('[Firestore] Schedules fetch notice:', err);
    return null;
  }
}

export async function deleteScheduleFromFirestore(key: string): Promise<CloudWriteResult> {
  return deleteDocWithQueue('schedules', key);
}

// ==========================================
// Staff Attendance Cloud Sync (/staff_attendance)
// ==========================================
function toFirestoreStaffAttendanceDoc(log: AttendanceLog) {
  return stripUndefined({
    ...log,
    staffName: log.empName || 'Clinical Staff',
    staffKey: log.empId || '',
    geofenceVerified: Boolean(log.verified),
    syncStatus: 'synced',
    updatedAt: new Date().toISOString(),
  });
}

function fromFirestoreStaffAttendanceDoc(id: string, data: any): AttendanceLog {
  return {
    ...data,
    id: data.id || id,
    empId: data.empId || data.staffKey || '',
    empName: data.empName || data.staffName || 'Clinical Staff',
    verified: typeof data.verified === 'boolean' ? data.verified : Boolean(data.geofenceVerified),
    syncStatus: 'synced',
  } as AttendanceLog;
}

export async function upsertStaffAttendanceLogInFirestore(log: AttendanceLog): Promise<CloudWriteResult> {
  if (!log || !log.id) return { ok: false, error: 'Missing log ID' };
  return setDocWithQueue('staff_attendance', log.id, toFirestoreStaffAttendanceDoc(log));
}

export async function deleteStaffAttendanceLogInFirestore(logId: string): Promise<CloudWriteResult> {
  return deleteDocWithQueue('staff_attendance', logId);
}

export async function saveStaffAttendanceToFirestore(logs: AttendanceLog[]): Promise<CloudWriteResult> {
  if (!Array.isArray(logs)) return { ok: true };
  const results = await Promise.all(
    logs.map((log) => (log && log.id ? upsertStaffAttendanceLogInFirestore(log) : Promise.resolve({ ok: true })))
  );
  return results.find((r) => !r.ok) || { ok: true };
}

export async function fetchStaffAttendanceFromFirestore(): Promise<AttendanceLog[] | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'staff_attendance'));
    const logs: AttendanceLog[] = [];
    snap.forEach((d) => logs.push(fromFirestoreStaffAttendanceDoc(d.id, d.data())));
    return logs;
  } catch (err) {
    console.warn('[Firestore] Staff attendance fetch notice:', err);
    return null;
  }
}

// ==========================================
// Patient Attendance Cloud Sync (/patient_attendance)
// ==========================================
export async function upsertPatientAttendanceRecordInFirestore(
  rec: PatientAttendanceRecord
): Promise<CloudWriteResult> {
  if (!rec || !rec.id) return { ok: false, error: 'Missing record ID' };
  return setDocWithQueue('patient_attendance', rec.id, {
    ...rec,
    patientName: rec.patientName || 'Patient',
    syncStatus: 'synced',
    updatedAt: new Date().toISOString(),
  });
}

export async function savePatientAttendanceToFirestore(
  records: Record<string, any>
): Promise<CloudWriteResult> {
  if (!records || typeof records !== 'object') return { ok: true };
  const results = await Promise.all(
    Object.entries(records).map(([id, rec]) =>
      rec && typeof rec === 'object'
        ? upsertPatientAttendanceRecordInFirestore({ ...rec, id: rec.id || id })
        : Promise.resolve({ ok: true })
    )
  );
  return results.find((r) => !r.ok) || { ok: true };
}

export async function fetchPatientAttendanceFromFirestore(): Promise<Record<string, any> | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'patient_attendance'));
    const map: Record<string, any> = {};
    snap.forEach((d) => {
      map[d.id] = { ...d.data(), id: d.data().id || d.id, syncStatus: 'synced' };
    });
    return map;
  } catch (err) {
    console.warn('[Firestore] Patient attendance fetch notice:', err);
    return null;
  }
}

// ==========================================
// Users & Waitlist Cloud Sync
// ==========================================
export async function saveUsersToFirestore(users: Record<string, any>): Promise<void> {
  if (!users || typeof users !== 'object') return;
  await Promise.all(
    Object.entries(users).map(([username, user]) =>
      user && typeof user === 'object'
        ? setDocWithQueue('users', username, { ...user, updatedAt: new Date().toISOString() })
        : Promise.resolve()
    )
  );
}

export async function deleteUserFromFirestore(username: string): Promise<void> {
  await deleteDocWithQueue('users', username);
}

export async function fetchUsersFromFirestore(): Promise<Record<string, any> | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'users'));
    const map: Record<string, any> = {};
    snap.forEach((d) => {
      map[d.id] = d.data();
    });
    return map;
  } catch (err) {
    console.warn('[Firestore] Users fetch notice:', err);
    return null;
  }
}

export async function saveWaitlistToFirestore(waitlist: any[]): Promise<void> {
  if (!Array.isArray(waitlist)) return;
  await Promise.all(
    waitlist.map((entry) =>
      entry && entry.id
        ? setDocWithQueue('waitlist', entry.id, { ...entry, updatedAt: new Date().toISOString() })
        : Promise.resolve()
    )
  );
}

export async function fetchWaitlistFromFirestore(): Promise<any[] | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'waitlist'));
    const list: any[] = [];
    snap.forEach((d) => list.push(d.data()));
    return list;
  } catch (err) {
    console.warn('[Firestore] Waitlist fetch notice:', err);
    return null;
  }
}

// ==========================================
// Receipts, Client Profiles & Announcements Cloud Sync
// ==========================================
export async function saveReceiptsToFirestore(receipts: DualReceiptRecord[]): Promise<void> {
  if (!Array.isArray(receipts)) return;
  await Promise.all(
    receipts.map((rec) =>
      rec && rec.id
        ? setDocWithQueue('receipts', rec.id, {
            ...rec,
            grn: rec.grn || rec.receiptNo || '',
            receivedFrom: rec.receivedFrom || 'Client',
            updatedAt: new Date().toISOString(),
          })
        : Promise.resolve()
    )
  );
}

export async function deleteReceiptFromFirestore(receiptId: string): Promise<void> {
  await deleteDocWithQueue('receipts', receiptId);
}

export async function fetchReceiptsFromFirestore(): Promise<DualReceiptRecord[] | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'receipts'));
    const list: DualReceiptRecord[] = [];
    snap.forEach((d) => list.push(d.data() as DualReceiptRecord));
    return list;
  } catch (err) {
    console.warn('[Firestore] Receipts fetch notice:', err);
    return null;
  }
}

export async function saveClientProfilesToFirestore(profiles: Record<string, ClientProfile>): Promise<void> {
  if (!profiles || typeof profiles !== 'object') return;
  await Promise.all(
    Object.entries(profiles).map(([grn, profile]) =>
      profile && grn
        ? setDocWithQueue('client_profiles', grn, {
            ...profile,
            grn: profile.grn || grn,
            studentName: profile.studentName || profile.guardianName || 'Student',
            updatedAt: new Date().toISOString(),
          })
        : Promise.resolve()
    )
  );
}

export async function fetchClientProfilesFromFirestore(): Promise<Record<string, ClientProfile> | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'client_profiles'));
    const map: Record<string, ClientProfile> = {};
    snap.forEach((d) => {
      map[d.id] = d.data() as ClientProfile;
    });
    return map;
  } catch (err) {
    console.warn('[Firestore] Client profiles fetch notice:', err);
    return null;
  }
}

export async function saveAnnouncementsToFirestore(announcements: ClinicAnnouncement[]): Promise<void> {
  if (!Array.isArray(announcements)) return;
  await Promise.all(
    announcements.map((a) =>
      a && a.id
        ? setDocWithQueue('announcements', a.id, {
            ...a,
            title: a.title || 'Notice',
            message: a.message || '',
            updatedAt: new Date().toISOString(),
          })
        : Promise.resolve()
    )
  );
}

export async function deleteAnnouncementFromFirestore(id: string): Promise<void> {
  await deleteDocWithQueue('announcements', id);
}

export async function fetchAnnouncementsFromFirestore(): Promise<ClinicAnnouncement[] | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'announcements'));
    const list: ClinicAnnouncement[] = [];
    snap.forEach((d) => list.push(d.data() as ClinicAnnouncement));
    return list;
  } catch (err) {
    console.warn('[Firestore] Announcements fetch notice:', err);
    return null;
  }
}

// ==========================================
// Real-Time Firestore Listeners (Includes Deletes & Empty States)
// ==========================================
export function subscribeToFirestoreUpdates(callbacks: {
  onSchedules?: (schedules: Record<string, any>) => void;
  onUsers?: (users: Record<string, any>) => void;
  onWaitlist?: (waitlist: any[]) => void;
  onPatientAttendance?: (records: Record<string, any>) => void;
  onStaffAttendance?: (logs: AttendanceLog[]) => void;
  onReceipts?: (receipts: DualReceiptRecord[]) => void;
  onClientProfiles?: (profiles: Record<string, ClientProfile>) => void;
  onAnnouncements?: (announcements: ClinicAnnouncement[]) => void;
}): () => void {
  const unsubscribers: (() => void)[] = [];

  const watchMapCollection = (
    colName: string,
    onUpdate?: (map: Record<string, any>) => void,
    transform?: (id: string, data: any) => any
  ) => {
    if (!onUpdate) return;
    const unsub = onSnapshot(
      collection(db, colName),
      { includeMetadataChanges: true },
      (snap) => {
        const map: Record<string, any> = {};
        snap.forEach((d) => {
          map[d.id] = transform ? transform(d.id, d.data()) : d.data();
        });
        onUpdate(map);
      },
      (err) => console.warn(`Firestore ${colName} listener error:`, err.message)
    );
    unsubscribers.push(unsub);
  };

  const watchListCollection = (
    colName: string,
    onUpdate?: (list: any[]) => void,
    transform?: (id: string, data: any) => any
  ) => {
    if (!onUpdate) return;
    const unsub = onSnapshot(
      collection(db, colName),
      { includeMetadataChanges: true },
      (snap) => {
        const list: any[] = [];
        snap.forEach((d) => list.push(transform ? transform(d.id, d.data()) : d.data()));
        onUpdate(list);
      },
      (err) => console.warn(`Firestore ${colName} listener error:`, err.message)
    );
    unsubscribers.push(unsub);
  };

  watchMapCollection('schedules', callbacks.onSchedules);
  watchMapCollection('users', callbacks.onUsers);
  watchListCollection('waitlist', callbacks.onWaitlist);
  watchMapCollection('patient_attendance', callbacks.onPatientAttendance, (id, data) => ({
    ...data,
    id: data.id || id,
    syncStatus: 'synced',
  }));
  watchListCollection('staff_attendance', callbacks.onStaffAttendance, fromFirestoreStaffAttendanceDoc);
  watchListCollection('receipts', callbacks.onReceipts);
  watchMapCollection('client_profiles', callbacks.onClientProfiles);
  watchListCollection('announcements', callbacks.onAnnouncements);

  return () => {
    unsubscribers.forEach((fn) => fn());
  };
}
