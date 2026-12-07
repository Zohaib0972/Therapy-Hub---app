import {
  ClientProfile,
  ClientScheduleSessionItem,
  DAYS_LIST,
  DayKey,
  DualReceiptRecord,
  ScheduleMap,
  TherapistSchedule,
  UserAccount,
  normalizeBranchId,
} from '../types';
import { getSlotTimeForDay } from './scheduleUtils';

export const STORAGE_KEY_RECEIPTS = 'therapy_hub_receipts_records_v1';
export const STORAGE_KEY_CLIENT_PROFILES = 'therapy_hub_client_profiles_v1';
export const STORAGE_KEY_ANNOUNCEMENTS = 'therapy_hub_announcements_v1';
export const STORAGE_KEY_NEXT_GRN = 'therapy_hub_next_grn_no_v1';

/**
 * Normalizes any GRN string (e.g. "gr1001", "GR 1001", "GR-1001") into "GR-1001".
 */
export function normalizeGrn(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().toUpperCase();
  const grMatch = trimmed.match(/^GR[-_\s]?(\d+)$/i);
  if (grMatch) {
    return `GR-${grMatch[1]}`;
  }
  const numOnly = trimmed.match(/^(\d{3,})$/);
  if (numOnly) {
    return `GR-${numOnly[1]}`;
  }
  return trimmed;
}

/**
 * Extracts numeric sequence from GRN like GR-1001 -> 1001
 */
export function extractGrnNumber(grn?: string): number | null {
  if (!grn) return null;
  const match = grn.trim().match(/GR[-_\s]?(\d+)/i);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return isNaN(n) ? null : n;
}

/**
 * Generates the next unique auto-incremented GRN (starting from GR-1001).
 */
export function generateNextGrn(
  receipts: DualReceiptRecord[] = [],
  clientProfiles: Record<string, ClientProfile> = {},
  users: Record<string, UserAccount> = {},
  minCounter = 1001
): string {
  let maxNum = minCounter - 1;

  const inspect = (candidate?: string) => {
    const n = extractGrnNumber(candidate);
    if (n !== null && n > maxNum) {
      maxNum = n;
    }
  };

  receipts.forEach((r) => {
    inspect(r.grn);
    inspect(r.receiptNo);
  });

  Object.values(clientProfiles || {}).forEach((cp) => {
    inspect(cp?.grn);
  });

  Object.values(users || {}).forEach((u) => {
    inspect(u?.grn);
  });

  return `GR-${Math.max(minCounter, maxNum + 1)}`;
}

/**
 * Finds an existing GRN for a returning child/guardian so repeat monthly receipts stay under the same GRN.
 */
export function findExistingGrnForClient(
  name: string,
  phone: string | undefined,
  receipts: DualReceiptRecord[] = [],
  clientProfiles: Record<string, ClientProfile> = {},
  users: Record<string, UserAccount> = {}
): string | null {
  const cleanName = (name || '').trim().toLowerCase();
  const cleanDigits = (phone || '').replace(/\D/g, '').slice(-10);

  // 1. Check client profiles first
  for (const profile of Object.values(clientProfiles || {})) {
    if (!profile?.grn) continue;
    const pStudent = (profile.studentName || '').trim().toLowerCase();
    const pGuardian = (profile.guardianName || '').trim().toLowerCase();
    const pDigits = (profile.phone || '').replace(/\D/g, '').slice(-10);

    if (cleanName && (pStudent === cleanName || pGuardian === cleanName)) {
      return normalizeGrn(profile.grn);
    }
    if (cleanDigits.length >= 9 && pDigits === cleanDigits && (!cleanName || pStudent.includes(cleanName) || pGuardian.includes(cleanName))) {
      return normalizeGrn(profile.grn);
    }
  }

  // 2. Fallback check Parent user accounts
  for (const u of Object.values(users || {})) {
    if (!u || u.role !== 'parent') continue;
    const g = normalizeGrn(u.grn || u.username);
    if (!g.startsWith('GR-')) continue;
    const uStudent = (u.studentName || '').trim().toLowerCase();
    const uGuardian = (u.guardianName || '').trim().toLowerCase();
    const uBaseName = (u.name || '').replace(/\s*\(parent\)\s*$/i, '').trim().toLowerCase();
    if (cleanName && (uStudent === cleanName || uGuardian === cleanName || uBaseName === cleanName)) {
      return g;
    }
  }

  // 3. Fallback check receipts
  for (const r of receipts || []) {
    const g = normalizeGrn(r.grn || r.receiptNo);
    if (!g.startsWith('GR-')) continue;
    const rStudent = (r.studentName || '').trim().toLowerCase();
    const rGuardian = (r.receivedFrom || '').trim().toLowerCase();
    if (cleanName && (rStudent === cleanName || rGuardian === cleanName)) {
      return g;
    }
  }

  return null;
}

/**
 * Migrates legacy TH-1021..TH-1024 records cleanly onto canonical GR-1001..GR-1004 identifiers.
 */
export function migrateReceiptsToGrn(rawReceipts: DualReceiptRecord[]): DualReceiptRecord[] {
  const legacyMap: Record<string, string> = {
    'TH-1021': 'GR-1001',
    'TH-1022': 'GR-1002',
    'TH-1023': 'GR-1003',
    'TH-1024': 'GR-1004',
  };

  let runningNum = 1005;
  return (rawReceipts || []).map((r) => {
    const existingGrn = normalizeGrn(r.grn);
    if (existingGrn.startsWith('GR-')) {
      return {
        ...r,
        grn: existingGrn,
        receiptNo: existingGrn,
        branchId: r.branchId || (r.branchSubtitle?.toLowerCase().includes('johar') ? 'johar' : 'pechs'),
      };
    }

    const legacyNo = (r.receiptNo || '').trim().toUpperCase();
    let assignedGrn = legacyMap[legacyNo];
    if (!assignedGrn) {
      if (/^GR-\d+$/i.test(legacyNo)) {
        assignedGrn = legacyNo;
      } else {
        assignedGrn = `GR-${runningNum++}`;
      }
    }

    return {
      ...r,
      grn: assignedGrn,
      receiptNo: assignedGrn,
      studentName: r.studentName || r.receivedFrom,
      parentPhone: r.parentPhone || '',
      branchId: r.branchId || (r.branchSubtitle?.toLowerCase().includes('johar') ? 'johar' : 'pechs'),
    };
  });
}

/**
 * Generates an easily readable, secure 8-character Parent Portal password.
 */
export function generateSecureParentPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;

  const pick = (charset: string): string => {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return charset[arr[0] % charset.length];
    }
    return charset[Math.floor(Math.random() * charset.length)];
  };

  // Format: TH-<Upper><Lower><Digit><Upper><Digit><Lower> (8 chars)
  return `TH${pick(upper)}${pick(digits)}@${pick(lower)}${pick(digits)}${pick(upper)}`;
}

/**
 * Normalizes Pakistani & international numbers into clean digits for WhatsApp wa.me links.
 * Example: "0333-3510743" -> "923333510743"
 */
export function formatPhoneForWhatsApp(rawPhone?: string): string {
  if (!rawPhone) return '';
  // Take first number if slash-separated like "0333-3510743 / 0309-2361477"
  const firstSegment = rawPhone.split(/[/,;]/)[0] || rawPhone;
  let digits = firstSegment.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = `92${digits.slice(1)}`;
  } else if (digits.length === 10 && digits.startsWith('3')) {
    digits = `92${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const cleanPhone = formatPhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Aggregates live weekly therapy sessions for a client identified by GRN (and/or child name)
 * across live Therapist Schedules (preserving OFF/Absent notices) plus latest Fee Receipt Timetable.
 */
export function buildClientLiveSchedule(params: {
  grn: string;
  studentName?: string;
  guardianName?: string;
  schedules: ScheduleMap;
  receipts: DualReceiptRecord[];
  clientProfile?: ClientProfile;
}): ClientScheduleSessionItem[] {
  const { grn, studentName, guardianName, schedules, receipts, clientProfile } = params;
  const cleanGrn = normalizeGrn(grn);
  const candidateNames = new Set<string>();
  const addCandidate = (n?: string) => {
    const clean = (n || '')
      .replace(/^(mr\.|ms\.|mrs\.|master|baby|dr\.)\s+/i, '')
      .trim()
      .toLowerCase();
    if (clean && clean.length >= 2) candidateNames.add(clean);
  };
  addCandidate(studentName);
  addCandidate(guardianName);
  addCandidate(clientProfile?.studentName);
  addCandidate(clientProfile?.guardianName);

  const items: ClientScheduleSessionItem[] = [];
  const coveredSignatures = new Set<string>();

  // 1. Live Therapist Rosters (authoritative for live OFF/absent notices and exact slot timings)
  Object.values(schedules || {}).forEach((sched: TherapistSchedule) => {
    if (!sched || !Array.isArray(sched.slots)) return;
    const branchLabel = normalizeBranchId(sched.branch) === 'pechs' ? 'PECHS Campus' : 'Johar Main Branch';

    sched.slots.forEach((slot) => {
      if (!slot || slot.isBreak) return;
      DAYS_LIST.forEach((dayInfo) => {
        const cellVal = (slot[dayInfo.key] || '').trim();
        const cellGrn = normalizeGrn(slot.dayGrns?.[dayInfo.key]);
        const normalizedCell = cellVal.toLowerCase();

        const matchesGrn = Boolean(cleanGrn && cellGrn && cellGrn === cleanGrn);
        const belongsToDifferentGrn = Boolean(cleanGrn && cellGrn && cellGrn !== cleanGrn);
        const matchesName =
          !belongsToDifferentGrn &&
          Boolean(normalizedCell) &&
          Array.from(candidateNames).some(
            (cn) => normalizedCell === cn || normalizedCell.includes(cn) || (cn.includes(normalizedCell) && normalizedCell.length >= 4)
          );

        if (matchesGrn || matchesName) {
          const timing = getSlotTimeForDay(slot, dayInfo.key);
          const offInfo = slot.slotOffStatus?.[dayInfo.key];
          const isOff = Boolean(offInfo?.isOff);
          const sig = `${sched.title.toLowerCase()}|${dayInfo.key}|${timing.toLowerCase()}`;
          coveredSignatures.add(sig);

          items.push({
            id: `live-${sched.key}-${slot.id}-${dayInfo.key}`,
            source: 'live-roster',
            therapistName: sched.title,
            sessionType: sched.department || 'Clinical Therapy',
            daysLabel: dayInfo.label,
            dayKey: dayInfo.key,
            timing,
            branch: branchLabel,
            status: isOff ? 'OFF / Absent' : 'Scheduled',
            offReason: offInfo?.reason,
            offDate: offInfo?.date,
          });
        }
      });
    });
  });

  // 2. Published Receipt Timetable / Client Profile Timetable
  const matchingReceipts = (receipts || [])
    .filter((r) => normalizeGrn(r.grn || r.receiptNo) === cleanGrn)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const timetableSource =
    clientProfile?.sessionTimetable?.length
      ? clientProfile.sessionTimetable
      : matchingReceipts[0]?.sessionTimetable || [];

  const branchSource =
    clientProfile?.branch === 'pechs'
      ? 'PECHS Campus'
      : clientProfile?.branch === 'johar'
      ? 'Johar Main Branch'
      : matchingReceipts[0]?.branchSubtitle?.toLowerCase().includes('pechs')
      ? 'PECHS Campus'
      : 'Johar Main Branch';

  timetableSource.forEach((row) => {
    const therapistClean = (row.therapistName || '').toLowerCase();
    const timingClean = (row.timings || '').toLowerCase();
    // Skip duplicates already matched in live roster by same therapist + timing
    const alreadyInLive = items.some(
      (it) =>
        it.therapistName.toLowerCase().includes(therapistClean.replace(/^(ms\.|dr\.|mr\.)\s*/i, '')) &&
        it.timing.toLowerCase() === timingClean
    );
    if (!alreadyInLive) {
      items.push({
        id: `rcpt-${row.id}`,
        source: 'receipt-timetable',
        therapistName: row.therapistName,
        sessionType: row.sessionType,
        daysLabel: row.scheduledDays,
        timing: row.timings,
        branch: branchSource,
        status: 'Scheduled',
      });
    }
  });

  return items;
}

export function getPortalShareUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://therapyhub.pk';
}

/**
 * Formats complete WhatsApp message after receipt issuance / update with summary,
 * updated therapy schedule, Parent Portal link, GRN User ID, and Password.
 */
export function buildParentWhatsAppMessage(params: {
  receipt: DualReceiptRecord;
  parentUser?: UserAccount | null;
  liveSessions?: ClientScheduleSessionItem[];
  portalUrl?: string;
}): string {
  const { receipt, parentUser, liveSessions, portalUrl = getPortalShareUrl() } = params;
  const grn = normalizeGrn(receipt.grn || receipt.receiptNo);
  const clientDisplay = receipt.studentName && receipt.studentName !== receipt.receivedFrom
    ? `${receipt.studentName} (Guardian: ${receipt.prefix ? receipt.prefix + ' ' : ''}${receipt.receivedFrom})`
    : `${receipt.prefix ? receipt.prefix + ' ' : ''}${receipt.receivedFrom}`;

  const scheduleLines: string[] = [];
  if (liveSessions && liveSessions.length > 0) {
    liveSessions.forEach((s, idx) => {
      const statusTag = s.status === 'OFF / Absent' ? ` [OFF: ${s.offReason || 'Absent'}]` : '';
      scheduleLines.push(`${idx + 1}. ${s.sessionType} — ${s.therapistName} | ${s.daysLabel} (${s.timing})${statusTag}`);
    });
  } else if (receipt.sessionTimetable?.length) {
    receipt.sessionTimetable.forEach((row, idx) => {
      scheduleLines.push(`${idx + 1}. ${row.sessionType} — ${row.therapistName} | ${row.scheduledDays} (${row.timings})`);
    });
  }

  const branchDisplay = receipt.branchSubtitle?.toLowerCase().includes('pechs')
    ? 'PECHS Branch Campus'
    : 'Johar Branch (Main Branch)';

  const lines = [
    `*THERAPY HUB — Fee Receipt & Schedule Confirmation*`,
    ``,
    `*General Reg. No (GRN):* ${grn}`,
    `*Client / Student:* ${clientDisplay}`,
    `*Branch:* ${branchDisplay}`,
    `*Date:* ${receipt.date}${receipt.billingMonth ? ` (${receipt.billingMonth})` : ''}`,
    `*Amount Paid:* ${receipt.amountPaid} (${receipt.paymentMode})`,
    `*Details:* ${receipt.description}`,
    ``,
    `*Active Therapy Schedule:*`,
    ...(scheduleLines.length > 0 ? scheduleLines : ['• Schedule will appear inside your Parent Portal shortly.']),
    ``,
    `*Parent Portal Access (24/7 Live Schedule & Receipts):*`,
    `Portal Link: ${portalUrl}`,
    `User ID (GRN): ${grn}`,
    ...(parentUser?.pass ? [`Password: ${parentUser.pass}`] : [`Password: (Use your existing Parent Portal password)`]),
    ``,
    `You can log in anytime using your GRN & Password to view live session updates, off/leave alerts, fee history, and clinic notices.`,
  ];

  return lines.join('\n');
}

/**
 * Formats a WhatsApp message specifically from Schedule Management screen for a scheduled child.
 */
export function buildScheduleShareWhatsAppMessage(params: {
  grn: string;
  studentName: string;
  branchName: string;
  sessions: ClientScheduleSessionItem[];
  parentUser?: UserAccount | null;
  portalUrl?: string;
}): string {
  const { grn, studentName, branchName, sessions, parentUser, portalUrl = getPortalShareUrl() } = params;
  const cleanGrn = normalizeGrn(grn);

  const sessionLines = sessions.map((s, idx) => {
    const statusSuffix = s.status === 'OFF / Absent' ? ` [MARKED OFF: ${s.offReason || 'Absent'}]` : '';
    return `${idx + 1}. ${s.daysLabel} | ${s.timing} — ${s.therapistName} (${s.sessionType})${statusSuffix}`;
  });

  const lines = [
    `*THERAPY HUB — Updated Therapy Schedule*`,
    ``,
    `*GRN:* ${cleanGrn || 'Pending Registration'}`,
    `*Student Name:* ${studentName}`,
    `*Campus:* ${branchName}`,
    ``,
    `*Weekly Sessions:*`,
    ...(sessionLines.length > 0 ? sessionLines : ['• No sessions currently scheduled.']),
    ``,
    `*Parent Portal Login:*`,
    `Link: ${portalUrl}`,
    ...(cleanGrn ? [`User ID (GRN): ${cleanGrn}`] : []),
    ...(parentUser?.pass ? [`Password: ${parentUser.pass}`] : []),
  ];

  return lines.join('\n');
}
