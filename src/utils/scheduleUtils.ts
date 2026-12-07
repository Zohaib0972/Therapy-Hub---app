import { TherapistSchedule, ScheduleMap, DayKey, WaitlistEntry, UserAccount } from '../types';
import { generateUUID } from './offlineStorage';

export const STORAGE_KEY_SCHEDULES = 'therapy_hub_schedules_v1';
export const STORAGE_KEY_USERS = 'therapy_hub_users_v1';
export const STORAGE_KEY_SESSION = 'therapy_hub_active_session_v1';
export const STORAGE_KEY_WAITLIST = 'therapy_hub_waitlist_v1';

export const DEFAULT_WAITLIST: WaitlistEntry[] = [
  {
    id: 'wl-101',
    patientName: 'Ayan Ahmed',
    age: '6 years',
    contactNumber: '+92 300 2345678',
    guardianName: 'Mrs. Fatima Ahmed',
    category: 'Speech Therapy',
    priority: 'Urgent',
    preferredTherapistKey: 'MS FARHANA',
    preferredTherapistName: 'MS FARHANA (ST)',
    preferredDays: ['mon', 'wed', 'fri'],
    preferredTime: '03:15 PM - 04:00 PM',
    notes: 'Referred for expressive language delay and phonological articulation assessment.',
    registeredAt: '2026-09-21T09:30:00.000Z',
    registeredBy: 'zohaib',
    registeredByName: 'Zohaib Anwar',
    status: 'waiting',
  },
  {
    id: 'wl-102',
    patientName: 'Mirha Bilal',
    age: '4.5 years',
    contactNumber: '+92 321 8765432',
    guardianName: 'Bilal Tariq',
    category: 'Occupational Therapy',
    priority: 'Standard',
    preferredTherapistKey: 'MS SHAWANA',
    preferredTherapistName: 'MS SHAWANA (OT)',
    preferredDays: ['tue', 'thu', 'sat'],
    preferredTime: '11:30 AM - 12:15 PM',
    notes: 'Fine motor coordination, grip strengthening, and sensory processing therapy.',
    registeredAt: '2026-09-22T11:15:00.000Z',
    registeredBy: 'zohaib',
    registeredByName: 'Zohaib Anwar',
    status: 'waiting',
  },
  {
    id: 'wl-103',
    patientName: 'Muhammad Hamza',
    age: '7 years',
    contactNumber: '+92 333 4567890',
    guardianName: 'Dr. Usman Hamza',
    category: 'Sensory Integration',
    priority: 'Urgent',
    preferredTherapistKey: 'MS RAFIA',
    preferredTherapistName: 'MS RAFIA (OT)',
    preferredDays: ['mon', 'wed'],
    preferredTime: '02:30 PM - 03:15 PM',
    notes: 'Vestibular and proprioceptive input protocol recommended after initial assessment.',
    registeredAt: '2026-09-22T14:45:00.000Z',
    registeredBy: 'zohaib',
    registeredByName: 'Zohaib Anwar',
    status: 'waiting',
  },
  {
    id: 'wl-104',
    patientName: 'Zainab Rashid',
    age: '5 years',
    contactNumber: '+92 345 6789012',
    guardianName: 'Rashid Khan',
    category: 'Behavioral Therapy',
    priority: 'Standard',
    preferredTherapistKey: 'any',
    preferredTherapistName: 'Any Qualified Therapist',
    preferredDays: ['mon', 'tue', 'thu'],
    preferredTime: '10:45 AM - 11:30 AM',
    notes: 'Attention deficit and classroom transition behavior scaffolding.',
    registeredAt: '2026-09-23T08:20:00.000Z',
    registeredBy: 'zohaib',
    registeredByName: 'Zohaib Anwar',
    status: 'waiting',
  },
  {
    id: 'wl-105',
    patientName: 'Ibrahim Qureshi',
    age: '8 years',
    contactNumber: '+92 312 9988776',
    guardianName: 'Mrs. Qureshi',
    category: 'Speech Therapy',
    priority: 'Flexible',
    preferredTherapistKey: 'MS FARHANA',
    preferredTherapistName: 'MS FARHANA (ST)',
    preferredDays: ['tue', 'thu'],
    preferredTime: '04:00 PM - 04:45 PM',
    notes: 'Stuttering and fluency enhancement sessions.',
    registeredAt: '2026-09-23T10:00:00.000Z',
    registeredBy: 'zohaib',
    registeredByName: 'Zohaib Anwar',
    status: 'waiting',
  },
];

export function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    if (!item) return fallback;
    return JSON.parse(item) as T;
  } catch (err) {
    console.warn(`Error reading ${key} from localStorage:`, err);
    return fallback;
  }
}

export function saveToStorage<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    console.warn(`Error writing ${key} to localStorage:`, err);
  }
}

/**
 * Intelligently parse any time range string (e.g. "2:30 pm to 3:15 pm", "02:30 PM - 03:15 PM", "2:30 - 3:15 PM", "14:30 - 15:15", "3:15pm")
 * and compute the next slot based on the specified duration in minutes (default 45 minutes).
 *
 * Example:
 * Input: "2:30 pm to 3:15 pm", duration: 45
 * Output: "03:15 PM - 04:00 PM"
 */
export function calculateNextSlotTime(lastSlotTime: string, durationMinutes: number = 45): string {
  const fallback = '03:15 PM - 04:00 PM';
  if (!lastSlotTime || typeof lastSlotTime !== 'string') return fallback;

  try {
    const cleanStr = lastSlotTime.trim();

    // Match all time tokens: e.g. "2:30", "2:30pm", "03:15 PM", "15:15"
    const timeRegex = /(\d{1,2}):(\d{2})(?:\s*([ap]m))?/gi;
    const matches = Array.from(cleanStr.matchAll(timeRegex));

    if (matches.length === 0) return fallback;

    // The last match represents the end time of the previous slot
    const lastMatch = matches[matches.length - 1];
    let hours = parseInt(lastMatch[1], 10);
    const minutes = parseInt(lastMatch[2], 10);
    let modifier = lastMatch[3] ? lastMatch[3].toUpperCase() : null;

    if (isNaN(hours) || isNaN(minutes)) return fallback;

    // If modifier is missing on the last match, check if any token in the string has AM/PM
    if (!modifier) {
      for (const m of matches) {
        if (m[3]) {
          modifier = m[3].toUpperCase();
          break;
        }
      }
    }

    // Clinic context heuristic: If hours are between 1 and 7 and no AM/PM, it's afternoon PM
    // (e.g., 2:30 to 3:15 is afternoon 2:30 PM to 3:15 PM)
    if (!modifier) {
      if (hours >= 1 && hours <= 7) {
        modifier = 'PM';
      } else if (hours >= 8 && hours <= 11) {
        modifier = 'AM';
      } else if (hours === 12) {
        modifier = 'PM';
      }
    }

    if (modifier === 'PM' && hours < 12) hours += 12;
    if (modifier === 'AM' && hours === 12) hours = 0;

    const startDate = new Date();
    startDate.setHours(hours, minutes, 0, 0);

    const endDate = new Date(startDate.getTime() + durationMinutes * 60000);

    const formatTime = (dateObj: Date) => {
      let h = dateObj.getHours();
      const m = dateObj.getMinutes();
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12;
      h = h ? h : 12;
      const hStr = h < 10 ? '0' + h : '' + h;
      const mStr = m < 10 ? '0' + m : '' + m;
      return `${hStr}:${mStr} ${ampm}`;
    };

    return `${formatTime(startDate)} - ${formatTime(endDate)}`;
  } catch (err) {
    console.error('Time parse error:', err);
    return fallback;
  }
}

/**
 * Get the slot's timing for a specific day (falls back to slot.time)
 */
export function getSlotTimeForDay(slot: { time: string; dayTimes?: Partial<Record<DayKey, string>> }, dayKey: DayKey): string {
  if (slot.dayTimes && slot.dayTimes[dayKey]) {
    return slot.dayTimes[dayKey]!;
  }
  return slot.time;
}

/**
 * Get the last slot's timing from a schedule (optionally for a specific day)
 */
export function getLastSlotTiming(schedule?: TherapistSchedule, dayKey?: DayKey): string {
  if (!schedule || !schedule.slots || schedule.slots.length === 0) return '';
  const lastSlot = schedule.slots[schedule.slots.length - 1];
  if (dayKey && lastSlot.dayTimes && lastSlot.dayTimes[dayKey]) {
    return lastSlot.dayTimes[dayKey]!;
  }
  return lastSlot.time || '';
}

/**
 * Calculate next slot time for a specific day
 */
export function calculateNextSlotTimeForDay(schedule?: TherapistSchedule, dayKey?: DayKey, durationMinutes: number = 45): string {
  const lastTime = getLastSlotTiming(schedule, dayKey);
  return calculateNextSlotTime(lastTime, durationMinutes);
}

export function normalizeBranchName(rawBranch?: string, therapistKey?: string): string {
  if (therapistKey) {
    const upperKey = therapistKey.toUpperCase();
    if (upperKey.includes('SHAWANA') || upperKey.includes('FARHANA') || upperKey.includes('ASIM') || upperKey.includes('HIRA')) {
      return 'Johar Branch (Main Branch)';
    }
    if (upperKey.includes('RAFIA') || upperKey.includes('VEENGAS') || upperKey.includes('WAIZAH')) {
      return 'PECHS Branch';
    }
  }

  if (!rawBranch) return 'Johar Branch (Main Branch)';
  const lower = rawBranch.toLowerCase();
  if (lower.includes('pechs')) return 'PECHS Branch';
  if (lower.includes('johar')) return 'Johar Branch (Main Branch)';
  return 'Johar Branch (Main Branch)';
}

/**
 * Checks whether a schedule entry belongs to a Parent Portal / GRN account instead of a clinical therapist.
 */
export function isParentScheduleEntry(
  key: string,
  sched?: Partial<TherapistSchedule> | null,
  users?: Record<string, UserAccount>
): boolean {
  const cleanKey = (key || '').trim();
  const schedKey = (sched?.key || '').trim();
  const title = (sched?.title || '').trim();
  const dept = (sched?.department || '').trim();

  if (/^GR[-_]?\d+$/i.test(cleanKey) || /^GR[-_]?\d+$/i.test(schedKey)) return true;
  if (/\(parent\)/i.test(title) || /\(parent\)/i.test(cleanKey)) return true;
  if (/parent\s*portal/i.test(title) || /parent\s*portal/i.test(dept)) return true;
  if (/^parent\s*[•·\-:]/i.test(title)) return true;

  if (users && typeof users === 'object') {
    const keyLower = cleanKey.toLowerCase();
    const schedKeyLower = schedKey.toLowerCase();
    const titleLower = title.toLowerCase();
    for (const u of Object.values(users)) {
      if (!u) continue;
      if (u.role === 'parent' || u.category === 'parent') {
        const uGrn = (u.grn || '').trim().toLowerCase();
        const uName = (u.name || '').trim().toLowerCase();
        const uUser = (u.username || '').trim().toLowerCase();
        const uStaffKey = (u.staffKey || '').trim().toLowerCase();
        if (
          (keyLower && (keyLower === uGrn || keyLower === uUser || keyLower === uStaffKey || keyLower === uName)) ||
          (schedKeyLower && (schedKeyLower === uGrn || schedKeyLower === uUser || schedKeyLower === uStaffKey || schedKeyLower === uName)) ||
          (titleLower && (titleLower === uName || (uGrn && titleLower.includes(uGrn))))
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Strips any bogus Parent Portal rosters from a ScheduleMap.
 */
export function purgeParentSchedules(
  schedules: ScheduleMap,
  users?: Record<string, UserAccount>
): { cleanedSchedules: ScheduleMap; removedKeys: string[] } {
  const cleanedSchedules: ScheduleMap = {};
  const removedKeys: string[] = [];
  for (const [k, v] of Object.entries(schedules || {})) {
    if (!v || typeof v !== 'object') continue;
    if (isParentScheduleEntry(k, v, users)) {
      removedKeys.push(k);
      continue;
    }
    cleanedSchedules[k] = v;
  }
  return { cleanedSchedules, removedKeys };
}

/**
 * Recursively unwraps nested schedules payload envelopes and returns a clean, sanitized ScheduleMap
 */
export function sanitizeSchedules(raw: any): ScheduleMap {
  let curr = raw;
  while (curr && typeof curr === 'object' && 'schedules' in curr && typeof curr.schedules === 'object' && curr.schedules !== null) {
    curr = curr.schedules;
  }
  if (!curr || typeof curr !== 'object' || Array.isArray(curr)) {
    return {};
  }
  const clean: ScheduleMap = {};
  for (const [k, v] of Object.entries(curr)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sched = v as any;
      if (Array.isArray(sched.slots) || typeof sched.title === 'string' || typeof sched.key === 'string') {
        if (isParentScheduleEntry(k, sched)) {
          continue;
        }
        clean[k] = {
          key: sched.key || k,
          title: sched.title || k,
          shift: sched.shift || '09:00 AM - 05:00 PM',
          branch: normalizeBranchName(sched.branch, sched.key || k),
          department: sched.department || 'Therapy',
          slots: Array.isArray(sched.slots) ? sched.slots : [],
        };
      }
    }
  }
  return clean;
}

/**
 * Recursively unwraps nested users payload envelopes and returns a clean, sanitized user record
 */
export function sanitizeUsers(raw: any): Record<string, any> {
  let curr = raw;
  while (curr && typeof curr === 'object' && 'users' in curr && typeof curr.users === 'object' && curr.users !== null) {
    curr = curr.users;
  }
  if (!curr || typeof curr !== 'object' || Array.isArray(curr)) {
    return {};
  }
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(curr)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const user = v as any;
      if (user.role && user.name) {
        clean[k] = user;
      }
    }
  }
  return clean;
}

export function getScheduleStats(schedule?: TherapistSchedule) {
  if (!schedule || !Array.isArray(schedule.slots)) {
    return {
      totalSlots: 0,
      bookedSlots: 0,
      openSlots: 0,
      breakSlots: 0,
      uniquePatients: 0,
    };
  }

  const days: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  let totalSlots = 0;
  let bookedSlots = 0;
  let breakSlots = 0;
  const patientsSet = new Set<string>();

  (schedule.slots || []).forEach((slot) => {
    if (!slot) return;
    days.forEach((day) => {
      totalSlots++;
      const val = (slot[day] || '').trim();
      const isBreakCell = Boolean(slot.isBreak) || val.toUpperCase().includes('BREAK');
      if (isBreakCell) {
        breakSlots++;
      } else if (val) {
        bookedSlots++;
        patientsSet.add(val.toUpperCase());
      }
    });
  });

  const openSlots = Math.max(0, totalSlots - bookedSlots - breakSlots);

  return {
    totalSlots,
    bookedSlots,
    openSlots,
    breakSlots,
    uniquePatients: patientsSet.size,
  };
}

export function exportScheduleToCsv(schedule: TherapistSchedule): void {
  if (!schedule || !Array.isArray(schedule.slots)) return;
  let csvContent = 'Time Slot,Slot Type,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday\r\n';

  schedule.slots.forEach((row) => {
    if (!row) return;
    const type = row.isBreak ? 'BREAK' : 'REGULAR SESSION';
    const sanitize = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
    const line = [
      sanitize(row.time),
      sanitize(type),
      sanitize(row.mon),
      sanitize(row.tue),
      sanitize(row.wed),
      sanitize(row.thu),
      sanitize(row.fri),
      sanitize(row.sat),
    ].join(',');
    csvContent += line + '\r\n';
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${(schedule.title || 'Therapist').replace(/[^a-zA-Z0-9]/g, '_')}_Schedule.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportAllSchedulesToCsv(schedules: ScheduleMap): void {
  let csvContent = 'Therapist,Shift,Time Slot,Slot Type,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday\r\n';

  (Object.values(schedules || {}) as TherapistSchedule[]).forEach((schedule) => {
    if (!schedule || !Array.isArray(schedule.slots)) return;
    schedule.slots.forEach((row) => {
      if (!row) return;
      const type = row.isBreak ? 'BREAK' : 'REGULAR SESSION';
      const sanitize = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
      const line = [
        sanitize(schedule.title),
        sanitize(schedule.shift),
        sanitize(row.time),
        sanitize(type),
        sanitize(row.mon),
        sanitize(row.tue),
        sanitize(row.wed),
        sanitize(row.thu),
        sanitize(row.fri),
        sanitize(row.sat),
      ].join(',');
      csvContent += line + '\r\n';
    });
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'Therapy_Hub_All_Staff_Schedules.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Checks whether a given user account represents a clinical therapist / specialist.
 * Parent Portal accounts are ALWAYS excluded.
 */
export function isTherapistUser(user?: UserAccount | null): boolean {
  if (!user) return false;
  if (user.role === 'parent' || user.category === 'parent') return false;
  if (/\bparent\b/i.test(user.title || '') || /\(parent\)/i.test(user.name || '')) return false;
  if (user.grn && !user.category && user.role !== 'staff') return false;
  if (/^GR[-_]?\d+$/i.test((user.staffKey || '').trim())) return false;

  if (user.category === 'therapist') return true;
  if (user.role === 'staff') return true;
  if (user.staffKey && user.staffKey !== 'ALL') return true;
  const dept = (user.dept || '').toLowerCase();
  const title = (user.title || '').toLowerCase();
  if (/therap|psychol|clinical|rehab|speech|occupational|physio|behavior/i.test(dept)) return true;
  if (/therap|psychol|clinical|rehab|speech|occupational|physio|behavior/i.test(title)) return true;
  return false;
}

/**
 * Creates a clean default TherapistSchedule with standard 8 clinical slots
 */
export function createDefaultTherapistSchedule(
  name: string,
  staffKey?: string,
  branch?: string,
  department?: string,
  shift?: string
): TherapistSchedule {
  const cleanKey = (staffKey || name).trim().toUpperCase();
  const cleanBranch = normalizeBranchName(branch, cleanKey);
  const cleanDept = department || 'Therapy & Rehabilitation';
  const cleanShift = shift || '12:30 PM TO 06:00 PM';

  return {
    key: cleanKey,
    title: name,
    shift: cleanShift,
    branch: cleanBranch,
    department: cleanDept,
    slots: [
      { id: generateUUID(), time: '12:30 PM - 01:15 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
      { id: generateUUID(), time: '01:15 PM - 02:00 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
      { id: generateUUID(), time: '02:00 PM - 02:30 PM', isBreak: true, mon: 'LUNCH / PRAYER BREAK', tue: 'LUNCH / PRAYER BREAK', wed: 'LUNCH / PRAYER BREAK', thu: 'LUNCH / PRAYER BREAK', fri: 'LUNCH / PRAYER BREAK', sat: 'LUNCH / PRAYER BREAK' },
      { id: generateUUID(), time: '02:30 PM - 03:15 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
      { id: generateUUID(), time: '03:15 PM - 04:00 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
      { id: generateUUID(), time: '04:00 PM - 04:45 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
      { id: generateUUID(), time: '04:45 PM - 05:30 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
      { id: generateUUID(), time: '05:30 PM - 06:00 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
    ],
  };
}

/**
 * Automatically reconciles and merges schedules with all therapists present in the user directory
 */
export function reconcileTherapistSchedules(
  currentSchedules: ScheduleMap,
  users: Record<string, UserAccount>,
  initialSchedules: ScheduleMap,
  deletedKeys: string[] = []
): { mergedSchedules: ScheduleMap; addedCount: number; removedKeys: string[] } {
  const deletedSet = new Set(deletedKeys.map((k) => k.toLowerCase().trim()));
  const { cleanedSchedules, removedKeys } = purgeParentSchedules(currentSchedules, users);
  const merged: ScheduleMap = { ...cleanedSchedules };
  let addedCount = 0;

  // 1. Ensure all initial clinic schedules are present unless explicitly deleted
  for (const [key, initSched] of Object.entries(initialSchedules)) {
    const cleanK = key.trim().toUpperCase();
    if (!deletedSet.has(cleanK.toLowerCase()) && !merged[cleanK] && !isParentScheduleEntry(cleanK, initSched, users)) {
      merged[cleanK] = initSched;
      addedCount++;
    }
  }

  // 2. Ensure every therapist account in the user directory has an active specialist roster
  for (const [username, user] of Object.entries(users)) {
    if (!isTherapistUser(user)) continue;

    const candidateKey = (user.staffKey || user.name || username).trim().toUpperCase();
    if (!candidateKey || deletedSet.has(candidateKey.toLowerCase()) || /^GR[-_]?\d+$/i.test(candidateKey)) continue;

    // Check if matching schedule already exists
    const exists = Object.keys(merged).some(
      (k) =>
        k.toLowerCase() === candidateKey.toLowerCase() ||
        (user.staffKey && k.toLowerCase() === user.staffKey.toLowerCase()) ||
        (merged[k]?.title && merged[k].title.toLowerCase().trim() === user.name.toLowerCase().trim())
    );

    if (!exists) {
      // Find from initial if defined
      const fromInit = Object.entries(initialSchedules).find(
        ([k, s]) =>
          k.toLowerCase() === candidateKey.toLowerCase() ||
          (user.staffKey && k.toLowerCase() === user.staffKey.toLowerCase()) ||
          (s?.title && s.title.toLowerCase().trim() === user.name.toLowerCase().trim())
      );

      if (fromInit) {
        merged[fromInit[0]] = fromInit[1];
      } else {
        merged[candidateKey] = createDefaultTherapistSchedule(
          user.name,
          candidateKey,
          user.branch,
          user.dept || user.title,
          user.shiftStart && user.shiftEnd ? `${user.shiftStart} TO ${user.shiftEnd}` : undefined
        );
      }
      addedCount++;
    }
  }

  return { mergedSchedules: merged, addedCount, removedKeys };
}
