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

// Initialize Firebase App singleton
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

// Initialize Firestore with specific database ID if configured
export const db: Firestore = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export interface CloudWriteResult {
  ok: boolean;
  error?: string;
}

function isNetworkOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Recursively removes `undefined` fields so Firestore `setDoc` never rejects
 * objects with optional undefined properties.
 */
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
  const info = {
    error: msg,
    operationType,
    path,
    projectId: firebaseConfig.projectId,
  };
  console.warn('[Firestore]', JSON.stringify(info));
  return msg;
}

// Critical connection verification as prescribed in Firebase skill
export async function testFirestoreConnection(): Promise<boolean> {
  if (isNetworkOffline()) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline status:', error.message);
      return false;
    }
    return true;
  }
}

// Immediately trigger non-blocking connection verification
testFirestoreConnection().catch(() => {});

// ==========================================
// Schedules & Slots Cloud Sync
// ==========================================
export async function upsertScheduleInFirestore(
  therapistKey: string,
  sched: TherapistSchedule
): Promise<CloudWriteResult> {
  if (isNetworkOffline()) return { ok: false, error: 'Device is offline' };
  try {
    if (!therapistKey || !sched || typeof sched !== 'object') {
      return { ok: false, error: 'Invalid schedule payload' };
    }
    const cleanSched = stripUndefined({
      ...sched,
      title: sched.title || therapistKey,
      slots: (sched.slots || []).map((s) => ({
        ...s,
        syncStatus: 'synced',
      })),
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'schedules', therapistKey), cleanSched, { merge: true });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: logFirestoreFailure('write', `schedules/${therapistKey}`, err) };
  }
}

export async function saveSchedulesToFirestore(schedules: Record<string, any>): Promise<CloudWriteResult> {
  if (isNetworkOffline()) return { ok: false, error: 'Device is offline' };
  try {
    if (!schedules || typeof schedules !== 'object') return { ok: true };
    const promises = Object.entries(schedules).map(([key, sched]) => {
      if (!sched || typeof sched !== 'object') return Promise.resolve();
      const cleanSched = stripUndefined({
        ...sched,
        title: sched.title || key,
        updatedAt: new Date().toISOString(),
      });
      return setDoc(doc(db, 'schedules', key), cleanSched, { merge: true });
    });
    await Promise.all(promises);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: logFirestoreFailure('write', 'schedules', err) };
  }
}

export async function fetchSchedulesFromFirestore(): Promise<Record<string, any> | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'schedules'));
    if (snap.empty) return null;
    const map: Record<string, any> = {};
    snap.forEach((d) => {
      map[d.id] = d.data();
    });
    return Object.keys(map).length > 0 ? map : null;
  } catch (err) {
    console.warn('[Firestore] Schedules fetch notice (falling back to server/local storage):', err);
    return null;
  }
}

export async function deleteScheduleFromFirestore(key: string): Promise<CloudWriteResult> {
  if (isNetworkOffline()) return { ok: false, error: 'Device is offline' };
  try {
    if (!key) return { ok: true };
    await deleteDoc(doc(db, 'schedules', key));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: logFirestoreFailure('delete', `schedules/${key}`, err) };
  }
}

// ==========================================
// Staff Attendance Cloud Sync (/staff_attendance)
// ==========================================
function toFirestoreStaffAttendanceDoc(log: AttendanceLog) {
  return stripUndefined({
    ...log,
    staffName: log.empName || 'Clinical Staff', // Required by firestore.rules line 55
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
  if (isNetworkOffline()) return { ok: false, error: 'Device is offline' };
  try {
    if (!log || !log.id) return { ok: false, error: 'Missing log ID' };
    await setDoc(doc(db, 'staff_attendance', log.id), toFirestoreStaffAttendanceDoc(log), { merge: true });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: logFirestoreFailure('write', `staff_attendance/${log?.id}`, err) };
  }
}

export async function deleteStaffAttendanceLogInFirestore(logId: string): Promise<CloudWriteResult> {
  if (isNetworkOffline()) return { ok: false, error: 'Device is offline' };
  try {
    if (!logId) return { ok: true };
    await deleteDoc(doc(db, 'staff_attendance', logId));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: logFirestoreFailure('delete', `staff_attendance/${logId}`, err) };
  }
}

export async function saveStaffAttendanceToFirestore(logs: AttendanceLog[]): Promise<CloudWriteResult> {
  if (isNetworkOffline()) return { ok: false, error: 'Device is offline' };
  try {
    if (!Array.isArray(logs)) return { ok: true };
    const promises = logs.map((log) => {
      if (!log || !log.id) return Promise.resolve();
      return setDoc(doc(db, 'staff_attendance', log.id), toFirestoreStaffAttendanceDoc(log), { merge: true });
    });
    await Promise.all(promises);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: logFirestoreFailure('write', 'staff_attendance', err) };
  }
}

export async function fetchStaffAttendanceFromFirestore(): Promise<AttendanceLog[] | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'staff_attendance'));
    if (snap.empty) return null;
    const logs: AttendanceLog[] = [];
    snap.forEach((d) => {
      logs.push(fromFirestoreStaffAttendanceDoc(d.id, d.data()));
    });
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
  if (isNetworkOffline()) return { ok: false, error: 'Device is offline' };
  try {
    if (!rec || !rec.id) return { ok: false, error: 'Missing record ID' };
    const cleanRec = stripUndefined({
      ...rec,
      patientName: rec.patientName || 'Patient', // Required by firestore.rules line 37
      syncStatus: 'synced',
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'patient_attendance', rec.id), cleanRec, { merge: true });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: logFirestoreFailure('write', `patient_attendance/${rec?.id}`, err) };
  }
}

export async function savePatientAttendanceToFirestore(
  records: Record<string, any>
): Promise<CloudWriteResult> {
  if (isNetworkOffline()) return { ok: false, error: 'Device is offline' };
  try {
    if (!records || typeof records !== 'object') return { ok: true };
    const promises = Object.entries(records).map(([id, rec]) => {
      if (!rec || typeof rec !== 'object') return Promise.resolve();
      const cleanRec = stripUndefined({
        ...rec,
        id: rec.id || id,
        patientName: rec.patientName || 'Patient',
        syncStatus: 'synced',
        updatedAt: new Date().toISOString(),
      });
      return setDoc(doc(db, 'patient_attendance', id), cleanRec, { merge: true });
    });
    await Promise.all(promises);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: logFirestoreFailure('write', 'patient_attendance', err) };
  }
}

export async function fetchPatientAttendanceFromFirestore(): Promise<Record<string, any> | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'patient_attendance'));
    if (snap.empty) return null;
    const map: Record<string, any> = {};
    snap.forEach((d) => {
      map[d.id] = { ...d.data(), id: d.data().id || d.id, syncStatus: 'synced' };
    });
    return Object.keys(map).length > 0 ? map : null;
  } catch (err) {
    console.warn('[Firestore] Patient attendance fetch notice (falling back to server/local storage):', err);
    return null;
  }
}

// ==========================================
// Users & Waitlist Cloud Sync
// ==========================================
export async function saveUsersToFirestore(users: Record<string, any>): Promise<void> {
  if (isNetworkOffline()) return;
  try {
    if (!users || typeof users !== 'object') return;
    const promises = Object.entries(users).map(([username, user]) => {
      if (!user || typeof user !== 'object') return Promise.resolve();
      return setDoc(
        doc(db, 'users', username),
        stripUndefined({
          ...user,
          updatedAt: new Date().toISOString(),
        }),
        { merge: true }
      );
    });
    await Promise.all(promises);
  } catch (err) {
    console.warn('[Firestore] Users sync notice:', err);
  }
}

export async function deleteUserFromFirestore(username: string): Promise<void> {
  if (isNetworkOffline()) return;
  try {
    if (!username) return;
    await deleteDoc(doc(db, 'users', username));
  } catch (err) {
    console.warn('[Firestore] Delete user notice:', err);
  }
}

export async function fetchUsersFromFirestore(): Promise<Record<string, any> | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'users'));
    if (snap.empty) return null;
    const map: Record<string, any> = {};
    snap.forEach((d) => {
      map[d.id] = d.data();
    });
    return Object.keys(map).length > 0 ? map : null;
  } catch (err) {
    console.warn('[Firestore] Users fetch notice (falling back to server/local storage):', err);
    return null;
  }
}

export async function saveWaitlistToFirestore(waitlist: any[]): Promise<void> {
  if (isNetworkOffline()) return;
  try {
    if (!Array.isArray(waitlist)) return;
    const promises = waitlist.map((entry) => {
      if (!entry || !entry.id) return Promise.resolve();
      return setDoc(
        doc(db, 'waitlist', entry.id),
        stripUndefined({
          ...entry,
          updatedAt: new Date().toISOString(),
        }),
        { merge: true }
      );
    });
    await Promise.all(promises);
  } catch (err) {
    console.error('Failed to sync waitlist to Firestore:', err);
  }
}

export async function fetchWaitlistFromFirestore(): Promise<any[] | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'waitlist'));
    if (snap.empty) return null;
    const list: any[] = [];
    snap.forEach((d) => {
      list.push(d.data());
    });
    return list;
  } catch (err) {
    console.warn('[Firestore] Waitlist fetch notice (falling back to server/local storage):', err);
    return null;
  }
}

// ==========================================
// Receipts, Client Profiles & Announcements Cloud Sync
// ==========================================
export async function saveReceiptsToFirestore(receipts: DualReceiptRecord[]): Promise<void> {
  if (isNetworkOffline()) return;
  try {
    if (!Array.isArray(receipts)) return;
    await Promise.all(
      receipts.map((rec) => {
        if (!rec || !rec.id) return Promise.resolve();
        return setDoc(
          doc(db, 'receipts', rec.id),
          stripUndefined({
            ...rec,
            grn: rec.grn || rec.receiptNo || '',
            receivedFrom: rec.receivedFrom || 'Client',
            updatedAt: new Date().toISOString(),
          }),
          { merge: true }
        );
      })
    );
  } catch (err) {
    console.warn('[Firestore] Receipts sync notice:', err);
  }
}

export async function deleteReceiptFromFirestore(receiptId: string): Promise<void> {
  if (isNetworkOffline() || !receiptId) return;
  try {
    await deleteDoc(doc(db, 'receipts', receiptId));
  } catch (err) {
    console.warn('[Firestore] Delete receipt notice:', err);
  }
}

export async function fetchReceiptsFromFirestore(): Promise<DualReceiptRecord[] | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'receipts'));
    if (snap.empty) return null;
    const list: DualReceiptRecord[] = [];
    snap.forEach((d) => list.push(d.data() as DualReceiptRecord));
    return list;
  } catch (err) {
    console.warn('[Firestore] Receipts fetch notice:', err);
    return null;
  }
}

export async function saveClientProfilesToFirestore(
  profiles: Record<string, ClientProfile>
): Promise<void> {
  if (isNetworkOffline()) return;
  try {
    if (!profiles || typeof profiles !== 'object') return;
    await Promise.all(
      Object.entries(profiles).map(([grn, profile]) => {
        if (!profile || !grn) return Promise.resolve();
        return setDoc(
          doc(db, 'client_profiles', grn),
          stripUndefined({
            ...profile,
            grn: profile.grn || grn,
            studentName: profile.studentName || profile.guardianName || 'Student',
            updatedAt: new Date().toISOString(),
          }),
          { merge: true }
        );
      })
    );
  } catch (err) {
    console.warn('[Firestore] Client profiles sync notice:', err);
  }
}

export async function fetchClientProfilesFromFirestore(): Promise<Record<string, ClientProfile> | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'client_profiles'));
    if (snap.empty) return null;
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

export async function saveAnnouncementsToFirestore(
  announcements: ClinicAnnouncement[]
): Promise<void> {
  if (isNetworkOffline()) return;
  try {
    if (!Array.isArray(announcements)) return;
    await Promise.all(
      announcements.map((a) => {
        if (!a || !a.id) return Promise.resolve();
        return setDoc(
          doc(db, 'announcements', a.id),
          stripUndefined({
            ...a,
            title: a.title || 'Notice',
            message: a.message || '',
          }),
          { merge: true }
        );
      })
    );
  } catch (err) {
    console.warn('[Firestore] Announcements sync notice:', err);
  }
}

export async function deleteAnnouncementFromFirestore(id: string): Promise<void> {
  if (isNetworkOffline() || !id) return;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    console.warn('[Firestore] Delete announcement notice:', err);
  }
}

export async function fetchAnnouncementsFromFirestore(): Promise<ClinicAnnouncement[] | null> {
  if (isNetworkOffline()) return null;
  try {
    const snap = await getDocs(collection(db, 'announcements'));
    if (snap.empty) return null;
    const list: ClinicAnnouncement[] = [];
    snap.forEach((d) => list.push(d.data() as ClinicAnnouncement));
    return list;
  } catch (err) {
    console.warn('[Firestore] Announcements fetch notice:', err);
    return null;
  }
}

// ==========================================
// Real-Time Firestore Listeners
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

  if (callbacks.onSchedules) {
    const unsub = onSnapshot(
      collection(db, 'schedules'),
      (snap) => {
        if (!snap.empty) {
          const map: Record<string, any> = {};
          snap.forEach((d) => {
            map[d.id] = d.data();
          });
          callbacks.onSchedules?.(map);
        }
      },
      (err) => {
        console.warn('Firestore schedules listener error:', err.message);
      }
    );
    unsubscribers.push(unsub);
  }

  if (callbacks.onUsers) {
    const unsub = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        if (!snap.empty) {
          const map: Record<string, any> = {};
          snap.forEach((d) => {
            map[d.id] = d.data();
          });
          callbacks.onUsers?.(map);
        }
      },
      (err) => {
        console.warn('Firestore users listener error:', err.message);
      }
    );
    unsubscribers.push(unsub);
  }

  if (callbacks.onWaitlist) {
    const unsub = onSnapshot(
      collection(db, 'waitlist'),
      (snap) => {
        if (!snap.empty) {
          const list: any[] = [];
          snap.forEach((d) => {
            list.push(d.data());
          });
          callbacks.onWaitlist?.(list);
        }
      },
      (err) => {
        console.warn('Firestore waitlist listener error:', err.message);
      }
    );
    unsubscribers.push(unsub);
  }

  if (callbacks.onPatientAttendance) {
    const unsub = onSnapshot(
      collection(db, 'patient_attendance'),
      (snap) => {
        if (!snap.empty) {
          const map: Record<string, any> = {};
          snap.forEach((d) => {
            map[d.id] = { ...d.data(), id: d.data().id || d.id, syncStatus: 'synced' };
          });
          callbacks.onPatientAttendance?.(map);
        }
      },
      (err) => {
        console.warn('Firestore patient attendance listener error:', err.message);
      }
    );
    unsubscribers.push(unsub);
  }

  if (callbacks.onStaffAttendance) {
    const unsub = onSnapshot(
      collection(db, 'staff_attendance'),
      (snap) => {
        if (!snap.empty) {
          const logs: AttendanceLog[] = [];
          snap.forEach((d) => {
            logs.push(fromFirestoreStaffAttendanceDoc(d.id, d.data()));
          });
          callbacks.onStaffAttendance?.(logs);
        }
      },
      (err) => {
        console.warn('Firestore staff attendance listener error:', err.message);
      }
    );
    unsubscribers.push(unsub);
  }

  if (callbacks.onReceipts) {
    const unsub = onSnapshot(
      collection(db, 'receipts'),
      (snap) => {
        if (!snap.empty) {
          const list: DualReceiptRecord[] = [];
          snap.forEach((d) => list.push(d.data() as DualReceiptRecord));
          callbacks.onReceipts?.(list);
        }
      },
      (err) => {
        console.warn('Firestore receipts listener error:', err.message);
      }
    );
    unsubscribers.push(unsub);
  }

  if (callbacks.onClientProfiles) {
    const unsub = onSnapshot(
      collection(db, 'client_profiles'),
      (snap) => {
        if (!snap.empty) {
          const map: Record<string, ClientProfile> = {};
          snap.forEach((d) => {
            map[d.id] = d.data() as ClientProfile;
          });
          callbacks.onClientProfiles?.(map);
        }
      },
      (err) => {
        console.warn('Firestore client profiles listener error:', err.message);
      }
    );
    unsubscribers.push(unsub);
  }

  if (callbacks.onAnnouncements) {
    const unsub = onSnapshot(
      collection(db, 'announcements'),
      (snap) => {
        if (!snap.empty) {
          const list: ClinicAnnouncement[] = [];
          snap.forEach((d) => list.push(d.data() as ClinicAnnouncement));
          callbacks.onAnnouncements?.(list);
        }
      },
      (err) => {
        console.warn('Firestore announcements listener error:', err.message);
      }
    );
    unsubscribers.push(unsub);
  }

  return () => {
    unsubscribers.forEach((fn) => fn());
  };
}
