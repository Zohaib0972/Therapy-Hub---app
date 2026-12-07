import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar,
  Clock,
  UserCheck,
  UserX,
  AlertCircle,
  Search,
  Filter,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  Plus,
  Building2,
  Users,
  CheckCircle2,
  Sparkles,
  FileSpreadsheet,
  RefreshCw,
  Edit2,
  X,
  Check,
  History,
  Trash2,
  RotateCcw,
  ShieldCheck,
  Eye,
  EyeOff,
  FileText,
  CloudOff,
} from 'lucide-react';
import {
  UserAccount,
  ScheduleMap,
  TherapistSchedule,
  DayKey,
  DAYS_LIST,
  PortalTheme,
  PatientAttendanceRecord,
  PatientAttendanceStatus,
  AuditLogEntry,
} from '../types';
import { loadFromStorage, saveToStorage } from '../utils/scheduleUtils';
import { generateUUID, OFFLINE_COLLECTION_KEYS, saveOfflineCollection } from '../utils/offlineStorage';
import { isOnlineNow } from '../utils/realtimeSync';
import { PatientReportModal } from './PatientReportModal';

export interface PatientAttendancePortalProps {
  currentUser: UserAccount;
  schedules: ScheduleMap;
  theme: PortalTheme;
  records?: Record<string, PatientAttendanceRecord>;
  onUpdateRecords?: (
    records: Record<string, PatientAttendanceRecord>,
    auditEntry?: AuditLogEntry,
    changedRecords?: PatientAttendanceRecord[]
  ) => void;
  auditLogs?: AuditLogEntry[];
  onShowToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onOpenAuditLog?: () => void;
}

const STORAGE_KEY_PATIENT_ATTENDANCE = 'therapy_hub_patient_attendance_v1';

// Helper to get formatted month label
function getMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

// Department Code classification
export type DeptCode = 'ALL' | 'OT' | 'ST' | 'BT' | 'PT' | 'RT' | 'OTHER';

export function getTherapistDeptCode(obj?: {
  department?: string;
  dept?: string;
  title?: string;
  key?: string;
  name?: string;
  username?: string;
}): 'OT' | 'ST' | 'BT' | 'PT' | 'RT' | 'OTHER' {
  if (!obj) return 'OTHER';
  const text = `${obj.department || ''} ${obj.dept || ''} ${obj.title || ''} ${obj.key || ''} ${obj.name || ''} ${obj.username || ''}`.toUpperCase();
  if (
    text.includes('OCCUPATIONAL') ||
    text.includes('(OT)') ||
    text.includes(' OT ') ||
    text.endsWith(' OT') ||
    text.startsWith('OT ') ||
    text.includes('SHAWANA') ||
    text.includes('RAFIA') ||
    text.includes('VEENGAS')
  ) {
    return 'OT';
  }
  if (
    text.includes('SPEECH') ||
    text.includes('(ST)') ||
    text.includes(' ST ') ||
    text.endsWith(' ST') ||
    text.startsWith('ST ') ||
    text.includes('FARHANA')
  ) {
    return 'ST';
  }
  if (
    text.includes('BEHAVIOUR') ||
    text.includes('BEHAVIOR') ||
    text.includes('(BT)') ||
    text.includes(' BT ') ||
    text.endsWith(' BT') ||
    text.startsWith('BT ') ||
    text.includes('WAIZAH')
  ) {
    return 'BT';
  }
  if (
    text.includes('PHYSICAL') ||
    text.includes('PHYSIO') ||
    text.includes('(PT)') ||
    text.includes(' PT ') ||
    text.endsWith(' PT') ||
    text.startsWith('PT ')
  ) {
    return 'PT';
  }
  if (
    text.includes('REMEDIAL') ||
    text.includes('(RT)') ||
    text.includes(' RT ') ||
    text.endsWith(' RT') ||
    text.startsWith('RT ')
  ) {
    return 'RT';
  }
  return 'OTHER';
}

export function getDeptDisplayName(code: string): string {
  switch (code) {
    case 'OT':
      return 'Occupational Therapy (OT)';
    case 'ST':
      return 'Speech Therapy (ST)';
    case 'BT':
      return 'Behaviour Therapy (BT)';
    case 'PT':
      return 'Physical Therapy (PT)';
    case 'RT':
      return 'Remedial Therapy (RT)';
    default:
      return 'Specialist Therapy';
  }
}

// Dynamic current month helpers
function getCurrentYearMonth(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthShortButtonLabel(yearMonth: string): string {
  const [yr, mo] = yearMonth.split('-').map(Number);
  if (!yr || !mo) return 'Today';
  const d = new Date(yr, mo - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }).replace(' ', " '");
}

// Generate selectable months dynamically centered around current calendar month
const PRESET_MONTHS = (() => {
  const today = new Date();
  const currentYm = getCurrentYearMonth();
  const list: Array<{ value: string; label: string }> = [];
  for (let offset = -6; offset <= 3; offset++) {
    const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const baseLabel = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    list.push({
      value: val,
      label: val === currentYm ? `${baseLabel} (Current)` : baseLabel,
    });
  }
  return list;
})();

// Generate all calendar days for a given YYYY-MM
interface MonthDayInfo {
  dateStr: string; // "2026-09-01"
  dayNum: number;
  dayOfWeek: string; // "Mon", "Tue", ...
  dayKey: DayKey | 'sun';
  isSunday: boolean;
  fullDateLabel: string;
}

function getDaysInMonth(yearMonth: string): MonthDayInfo[] {
  const [year, month] = yearMonth.split('-').map(Number);
  const totalDays = new Date(year, month, 0).getDate();
  const days: MonthDayInfo[] = [];

  const dayMap: Record<number, DayKey | 'sun'> = {
    0: 'sun',
    1: 'mon',
    2: 'tue',
    3: 'wed',
    4: 'thu',
    5: 'fri',
    6: 'sat',
  };

  const dayShortNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (let d = 1; d <= totalDays; d++) {
    const dObj = new Date(year, month - 1, d);
    const dayOfWeekIdx = dObj.getDay();
    const dayKey = dayMap[dayOfWeekIdx];
    const isSunday = dayOfWeekIdx === 0;
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const fullDateLabel = dObj.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    days.push({
      dateStr,
      dayNum: d,
      dayOfWeek: dayShortNames[dayOfWeekIdx],
      dayKey,
      isSunday,
      fullDateLabel,
    });
  }

  return days;
}

export const PatientAttendancePortal: React.FC<PatientAttendancePortalProps> = ({
  currentUser,
  schedules,
  theme,
  records: recordsProp,
  onUpdateRecords: onUpdateRecordsProp,
  auditLogs = [],
  onShowToast,
  onOpenAuditLog,
}) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.category === 'admin';

  // 1. Current Month & Selected Date State
  // Default to September 2026 as requested or current system month
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const today = new Date();
    const yr = today.getFullYear();
    const mo = String(today.getMonth() + 1).padStart(2, '0');
    return `${yr}-${mo}`;
  });

  const monthDays = useMemo(() => getDaysInMonth(selectedMonth), [selectedMonth]);

  // Selected date defaults to today or first day of selected month
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return todayStr.startsWith(selectedMonth) ? todayStr : `${selectedMonth}-01`;
  });

  // Ensure selectedDate is within selectedMonth
  useEffect(() => {
    if (!selectedDate.startsWith(selectedMonth)) {
      setSelectedDate(`${selectedMonth}-01`);
    }
  }, [selectedMonth, selectedDate]);

  // 2. Attendance Records State (Persisted in localStorage and synchronized with cloud server)
  const [internalRecords, setInternalRecords] = useState<Record<string, PatientAttendanceRecord>>(() =>
    recordsProp || loadFromStorage<Record<string, PatientAttendanceRecord>>(STORAGE_KEY_PATIENT_ATTENDANCE, {})
  );

  useEffect(() => {
    if (recordsProp) {
      setInternalRecords(recordsProp);
    }
  }, [recordsProp]);

  const records = recordsProp || internalRecords;

  const saveUpdatedRecords = (
    nextRecords: Record<string, PatientAttendanceRecord>,
    auditEntry?: AuditLogEntry,
    changedRecords?: PatientAttendanceRecord[]
  ) => {
    setInternalRecords(nextRecords);
    saveToStorage(STORAGE_KEY_PATIENT_ATTENDANCE, nextRecords);
    saveOfflineCollection(OFFLINE_COLLECTION_KEYS.PATIENT_ATTENDANCE, nextRecords).catch(() => {});
    if (onUpdateRecordsProp) {
      onUpdateRecordsProp(nextRecords, auditEntry, changedRecords);
    }
  };

  // 3. Department Identification & Filtering
  const staffDeptCode = useMemo(() => getTherapistDeptCode(currentUser), [currentUser]);
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<DeptCode>('ALL');

  // Available therapists depending on role & department
  const availableTherapists = useMemo(() => {
    const all = Object.values(schedules) as TherapistSchedule[];
    if (isAdmin) {
      if (selectedDeptFilter === 'ALL') return all;
      return all.filter((t) => getTherapistDeptCode(t) === selectedDeptFilter);
    }
    // Staff role: Strictly restricted to their OWN schedule and patients only (no other staff details)
    const myTherapists = all.filter(
      (t) =>
        (currentUser.staffKey && t.key === currentUser.staffKey) ||
        (t.title && t.title.toLowerCase().trim() === (currentUser.name || '').toLowerCase().trim())
    );
    if (myTherapists.length > 0) return myTherapists;
    if (currentUser.staffKey && schedules[currentUser.staffKey]) {
      return [schedules[currentUser.staffKey]];
    }
    return all.slice(0, 1);
  }, [schedules, isAdmin, selectedDeptFilter, currentUser.name, currentUser.staffKey]);

  // 4. Filters & View Options
  const [selectedTherapistKey, setSelectedTherapistKey] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | PatientAttendanceStatus>('all');
  const [viewMode, setViewMode] = useState<'daily' | 'month-overview'>('daily');
  const [showRemovedSessions, setShowRemovedSessions] = useState<boolean>(false);

  // Manual Add Session Modal state
  const [isAddSessionOpen, setIsAddSessionOpen] = useState(false);
  const [manualPatientName, setManualPatientName] = useState('');
  const [manualTime, setManualTime] = useState('10:00 AM - 10:45 AM');
  const [manualTherapistKey, setManualTherapistKey] = useState<string>(() => {
    const first = availableTherapists[0];
    return first ? first.key : 'MS SHAWANA';
  });

  // Session deletion confirmation modal state
  const [sessionToRemove, setSessionToRemove] = useState<PatientAttendanceRecord | null>(null);

  // Patient Report Dossier Modal state
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [selectedReportPatient, setSelectedReportPatient] = useState('');

  // Keep manualTherapistKey in sync when availableTherapists changes
  useEffect(() => {
    if (!availableTherapists.some((t) => t.key === manualTherapistKey)) {
      if (availableTherapists[0]) {
        setManualTherapistKey(availableTherapists[0].key);
      }
    }
  }, [availableTherapists, manualTherapistKey]);

  // Active Day Info
  const activeDayInfo = useMemo(() => {
    return monthDays.find((d) => d.dateStr === selectedDate) || monthDays[0];
  }, [monthDays, selectedDate]);

  // Count removed sessions for today
  const removedTodayCount = useMemo(() => {
    if (!activeDayInfo || activeDayInfo.isSunday) return 0;
    return (Object.values(records) as PatientAttendanceRecord[]).filter((r) => r.date === selectedDate && r.isRemoved).length;
  }, [records, selectedDate, activeDayInfo]);

  // 5. Derive Sessions for Selected Date with Department Access Rules
  // This automatically syncs patients from weekly schedules for that day of week!
  const daySessions = useMemo(() => {
    if (!activeDayInfo || activeDayInfo.isSunday) {
      return [];
    }

    const dayKey = activeDayInfo.dayKey as DayKey;
    const list: PatientAttendanceRecord[] = [];

    // A. Read from allowed therapists' schedules
    (availableTherapists || []).forEach((therapist) => {
      if (!therapist) return;
      if (selectedTherapistKey !== 'all' && therapist.key !== selectedTherapistKey) {
        return;
      }

      (therapist.slots || []).forEach((slot, slotIdx) => {
        if (!slot) return;
        const patientName = slot[dayKey]?.trim();
        const isBreak = slot.isBreak || (patientName && patientName.toUpperCase().includes('BREAK'));

        if (patientName && !isBreak) {
          const recId = `${selectedDate}_${therapist.key}_${slot.id || slotIdx}`;
          const existing = (records || {})[recId];

          const timeSlot =
            (slot.dayTimes && slot.dayTimes[dayKey]) || slot.time || '10:00 AM - 10:45 AM';

          // Check if patient name in the clinical slot has changed or was newly entered
          const isNameDifferent = existing && existing.patientName.trim().toUpperCase() !== patientName.toUpperCase();

          const sessionRecord: PatientAttendanceRecord = existing
            ? {
                ...existing,
                patientName,
                timeSlot,
                therapistName: therapist.title,
                department: therapist.department || existing.department || 'Therapy',
                // If patient was newly entered or changed in the schedule slot, guarantee it's active and not removed
                isRemoved: isNameDifferent ? false : existing.isRemoved,
              }
            : {
                id: recId,
                date: selectedDate,
                month: selectedMonth,
                dayKey,
                patientName,
                therapistKey: therapist.key,
                therapistName: therapist.title,
                department: therapist.department || 'Therapy',
                timeSlot,
                status: 'unmarked',
              };

          if (sessionRecord.isRemoved) {
            if (showRemovedSessions) {
              list.push(sessionRecord);
            }
          } else {
            list.push(sessionRecord);
          }
        }
      });
    });

    // B. Include any manually added records for this date
    (Object.values(records || {}) as PatientAttendanceRecord[]).forEach((rec) => {
      if (rec.date === selectedDate) {
        // If not already in list
        if (!list.some((item) => item.id === rec.id)) {
          const recDept = getTherapistDeptCode({
            department: rec.department,
            title: rec.therapistName,
            key: rec.therapistKey,
          });

          // Check role permission
          const isAllowedForRole =
            isAdmin ||
            recDept === staffDeptCode ||
            (currentUser.staffKey && rec.therapistKey === currentUser.staffKey);

          if (isAllowedForRole) {
            if (selectedTherapistKey === 'all' || rec.therapistKey === selectedTherapistKey) {
              if (rec.isRemoved) {
                if (showRemovedSessions) {
                  list.push(rec);
                }
              } else {
                list.push(rec);
              }
            }
          }
        }
      }
    });

    // Apply search filter
    return list.filter((item) => {
      const matchSearch =
        !searchQuery ||
        (item.patientName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.therapistName || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchStatus = statusFilter === 'all' || item.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [
    activeDayInfo,
    availableTherapists,
    selectedDate,
    selectedMonth,
    selectedTherapistKey,
    records,
    showRemovedSessions,
    searchQuery,
    statusFilter,
    isAdmin,
    staffDeptCode,
    currentUser.staffKey,
  ]);

  // Mark Status for a patient session with strict department authorization
  const handleSetStatus = (record: PatientAttendanceRecord, newStatus: PatientAttendanceStatus) => {
    // If not admin, ensure the patient belongs to their department
    if (!isAdmin) {
      const recDept = getTherapistDeptCode({
        department: record.department,
        title: record.therapistName,
        key: record.therapistKey,
      });

      const canMark =
        recDept === staffDeptCode ||
        (currentUser.staffKey && record.therapistKey === currentUser.staffKey);

      if (!canMark) {
        onShowToast(
          `Permission Denied: You belong to ${getDeptDisplayName(
            staffDeptCode
          )}. You cannot mark attendance for ${record.department} patients.`,
          'error'
        );
        return;
      }
    }

    const updated: PatientAttendanceRecord = {
      ...record,
      status: newStatus,
      markedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      markedBy: currentUser.name,
      lastModifiedBy: currentUser.name,
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };

    const nextRecords = {
      ...records,
      [record.id]: updated,
    };

    const auditEntry: AuditLogEntry = {
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      formattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ', Today',
      userName: currentUser.name,
      userRole: currentUser.role,
      userDept: currentUser.dept || record.department,
      actionType: 'PATIENT_STATUS',
      title: `Marked Patient ${newStatus.toUpperCase()}`,
      details: `Patient "${record.patientName}" marked as ${newStatus.toUpperCase()} by ${currentUser.name} (${record.therapistName}, ${record.timeSlot})`,
      entityName: record.patientName,
      therapistKey: record.therapistKey,
    };

    saveUpdatedRecords(nextRecords, auditEntry, [updated]);
    onShowToast(
      isOnlineNow()
        ? `${record.patientName}: Marked as ${newStatus.toUpperCase()}`
        : `${record.patientName}: Marked as ${newStatus.toUpperCase()} (Saved offline — queued for sync)`,
      'success'
    );
  };

  // Bulk mark all unmarked on current day as Present
  const handleMarkAllPresent = () => {
    if (daySessions.length === 0) return;

    const updates: Record<string, PatientAttendanceRecord> = {};
    let markedCount = 0;

    (daySessions || []).forEach((item) => {
      if (!item || item.isRemoved) return;
      // Permission check
      if (!isAdmin) {
        const recDept = getTherapistDeptCode({
          department: item.department,
          title: item.therapistName,
          key: item.therapistKey,
        });
        if (recDept !== staffDeptCode && item.therapistKey !== currentUser.staffKey) {
          return;
        }
      }

      updates[item.id] = {
        ...item,
        status: 'present',
        markedAt: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        markedBy: currentUser.name,
        lastModifiedBy: currentUser.name,
        syncStatus: 'pending',
        updatedAt: new Date().toISOString(),
      };
      markedCount++;
    });

    if (markedCount === 0) return;

    const nextRecords = {
      ...records,
      ...updates,
    };

    const auditEntry: AuditLogEntry = {
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      formattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ', Today',
      userName: currentUser.name,
      userRole: currentUser.role,
      userDept: currentUser.dept || 'Therapy',
      actionType: 'PATIENT_STATUS',
      title: `Bulk Marked Present (${markedCount} Patients)`,
      details: `${markedCount} patient sessions for ${activeDayInfo?.fullDateLabel} marked as Present by ${currentUser.name}`,
      entityName: 'Patient Attendance Register',
    };

    saveUpdatedRecords(nextRecords, auditEntry, Object.values(updates));
    onShowToast(
      isOnlineNow()
        ? `Marked ${markedCount} patient sessions as Present!`
        : `Marked ${markedCount} sessions Present (Saved offline — queued for sync)`,
      'success'
    );
  };

  // Add a manual session for this date (Employees & Admins)
  const handleAddManualSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualPatientName.trim()) {
      onShowToast('Please enter patient name', 'warning');
      return;
    }

    const therapist = schedules[manualTherapistKey];
    if (!isAdmin && therapist) {
      const therapistDept = getTherapistDeptCode(therapist);
      if (therapistDept !== staffDeptCode && manualTherapistKey !== currentUser.staffKey) {
        onShowToast(`You can only schedule patients for your department (${staffDeptCode})`, 'warning');
        return;
      }
    }

    const recId = generateUUID();
    const nowIso = new Date().toISOString();
    const newRecord: PatientAttendanceRecord = {
      id: recId,
      date: selectedDate,
      month: selectedMonth,
      dayKey: (activeDayInfo?.dayKey || 'mon') as DayKey,
      patientName: manualPatientName.trim(),
      therapistKey: manualTherapistKey,
      therapistName: therapist ? therapist.title : manualTherapistKey,
      department: therapist?.department || (isAdmin ? 'Therapy' : getDeptDisplayName(staffDeptCode)),
      timeSlot: manualTime.trim(),
      status: 'unmarked',
      addedBy: currentUser.name,
      addedAt: nowIso,
      isCustomOrExtra: true,
      lastModifiedBy: currentUser.name,
      syncStatus: 'pending',
      updatedAt: nowIso,
    };

    const nextRecords = {
      ...records,
      [recId]: newRecord,
    };

    const auditEntry: AuditLogEntry = {
      id: generateUUID(),
      timestamp: nowIso,
      formattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ', Today',
      userName: currentUser.name,
      userRole: currentUser.role,
      userDept: currentUser.dept || newRecord.department,
      actionType: 'PATIENT_ADDED',
      title: `Patient Session Added`,
      details: `Patient "${newRecord.patientName}" session added for ${newRecord.timeSlot} under ${newRecord.therapistName} by ${currentUser.name}`,
      entityName: newRecord.patientName,
      therapistKey: manualTherapistKey,
    };

    saveUpdatedRecords(nextRecords, auditEntry, [newRecord]);
    setManualPatientName('');
    setIsAddSessionOpen(false);
    onShowToast(
      isOnlineNow()
        ? `Added patient ${newRecord.patientName} for ${activeDayInfo?.fullDateLabel}`
        : `Added ${newRecord.patientName} offline — queued for sync`,
      'success'
    );
  };

  // Confirm removing a patient session (Employees & Admins)
  const handleConfirmRemove = () => {
    if (!sessionToRemove) return;

    // Check permission: employee can remove for their department
    if (!isAdmin) {
      const recDept = getTherapistDeptCode({
        department: sessionToRemove.department,
        title: sessionToRemove.therapistName,
        key: sessionToRemove.therapistKey,
      });
      const canRemove =
        recDept === staffDeptCode ||
        (currentUser.staffKey && sessionToRemove.therapistKey === currentUser.staffKey);
      if (!canRemove) {
        onShowToast(`You can only remove patients in your department (${staffDeptCode})`, 'error');
        setSessionToRemove(null);
        return;
      }
    }

    const updatedRecord: PatientAttendanceRecord = {
      ...sessionToRemove,
      isRemoved: true,
      removedBy: currentUser.name,
      removedAt: new Date().toISOString(),
      lastModifiedBy: currentUser.name,
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };

    const nextRecords = {
      ...records,
      [sessionToRemove.id]: updatedRecord,
    };

    const auditEntry: AuditLogEntry = {
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      formattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ', Today',
      userName: currentUser.name,
      userRole: currentUser.role,
      userDept: currentUser.dept || sessionToRemove.department,
      actionType: 'PATIENT_REMOVED',
      title: `Patient Session Removed`,
      details: `Patient "${sessionToRemove.patientName}" session for ${sessionToRemove.timeSlot} under ${sessionToRemove.therapistName} removed by ${currentUser.name}`,
      entityName: sessionToRemove.patientName,
      therapistKey: sessionToRemove.therapistKey,
    };

    saveUpdatedRecords(nextRecords, auditEntry, [updatedRecord]);
    onShowToast(`Removed patient session "${sessionToRemove.patientName}". Recorded in change log.`, 'info');
    setSessionToRemove(null);
  };

  // Restore a previously removed session
  const handleRestoreSession = (session: PatientAttendanceRecord) => {
    const restoredRecord: PatientAttendanceRecord = {
      ...session,
      isRemoved: false,
      removedBy: undefined,
      removedAt: undefined,
      lastModifiedBy: currentUser.name,
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };

    const nextRecords = {
      ...records,
      [session.id]: restoredRecord,
    };

    const auditEntry: AuditLogEntry = {
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      formattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ', Today',
      userName: currentUser.name,
      userRole: currentUser.role,
      userDept: currentUser.dept || session.department,
      actionType: 'PATIENT_ADDED',
      title: `Patient Session Restored`,
      details: `Patient "${session.patientName}" session at ${session.timeSlot} restored by ${currentUser.name}`,
      entityName: session.patientName,
      therapistKey: session.therapistKey,
    };

    saveUpdatedRecords(nextRecords, auditEntry, [restoredRecord]);
    onShowToast(`Restored patient session for "${session.patientName}"`, 'success');
  };

  // Restore all previously removed sessions for today in 1 click
  const handleRestoreAllRemovedForToday = () => {
    const updates: Record<string, PatientAttendanceRecord> = {};
    let count = 0;

    // 1. Un-remove any existing records for this date
    ((Object.values(records || {}) as unknown) as PatientAttendanceRecord[]).forEach((rec) => {
      if (rec.date === selectedDate && rec.isRemoved) {
        updates[rec.id] = {
          ...rec,
          isRemoved: false,
          removedBy: undefined,
          removedAt: undefined,
          lastModifiedBy: currentUser.name,
        };
        count++;
      }
    });

    // 2. Also ensure all active schedule slots for today have active attendance records
    if (activeDayInfo && !activeDayInfo.isSunday) {
      const dayKey = activeDayInfo.dayKey as DayKey;
      (availableTherapists || []).forEach((therapist) => {
        (therapist.slots || []).forEach((slot, slotIdx) => {
          const pName = slot[dayKey]?.trim();
          const isBrk = slot.isBreak || (pName && pName.toUpperCase().includes('BREAK'));
          if (pName && !isBrk) {
            const recId = `${selectedDate}_${therapist.key}_${slot.id || slotIdx}`;
            const existing = (records || {})[recId];
            if (existing && existing.isRemoved) {
              updates[recId] = {
                ...existing,
                patientName: pName,
                isRemoved: false,
                lastModifiedBy: currentUser.name,
              };
              count++;
            }
          }
        });
      });
    }

    if (count > 0 || Object.keys(updates).length > 0) {
      const stampedUpdates: Record<string, PatientAttendanceRecord> = {};
      const nowIso = new Date().toISOString();
      Object.entries(updates).forEach(([k, v]) => {
        stampedUpdates[k] = { ...v, syncStatus: 'pending', updatedAt: nowIso };
      });
      const nextRecords = { ...records, ...stampedUpdates };
      const auditEntry: AuditLogEntry = {
        id: generateUUID(),
        timestamp: nowIso,
        formattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ', Today',
        userName: currentUser.name,
        userRole: currentUser.role,
        userDept: currentUser.dept || 'All',
        actionType: 'BATCH_ACTION',
        title: `Restored ${count} Patient Sessions`,
        details: `Restored all ${count} removed patient sessions for ${activeDayInfo?.fullDateLabel || selectedDate} by ${currentUser.name}`,
      };
      saveUpdatedRecords(nextRecords, auditEntry, Object.values(stampedUpdates));
      setShowRemovedSessions(false);
      onShowToast(`Successfully restored all ${count} patient sessions!`, 'success');
    } else {
      onShowToast('No removed sessions found to restore for this date.', 'info');
    }
  };

  // Auto-Enroll & Sync All Patients from Weekly Schedule Slots for this date
  const handleAutoSyncSlotPatients = () => {
    if (!activeDayInfo || activeDayInfo.isSunday) {
      onShowToast('Sunday is a clinic holiday. No regular therapy sessions to sync.', 'info');
      return;
    }

    const dayKey = activeDayInfo.dayKey as DayKey;
    const updates: Record<string, PatientAttendanceRecord> = {};
    let syncedCount = 0;
    const nowIso = new Date().toISOString();

    (availableTherapists || []).forEach((therapist) => {
      if (!therapist) return;
      (therapist.slots || []).forEach((slot, slotIdx) => {
        if (!slot) return;
        const patientName = slot[dayKey]?.trim();
        const isBreak = slot.isBreak || (patientName && patientName.toUpperCase().includes('BREAK'));

        if (patientName && !isBreak) {
          const recId = `${selectedDate}_${therapist.key}_${slot.id || slotIdx}`;
          const existing = (records || {})[recId];
          const timeSlot =
            (slot.dayTimes && slot.dayTimes[dayKey]) || slot.time || '10:00 AM - 10:45 AM';

          updates[recId] = {
            id: recId,
            date: selectedDate,
            month: selectedMonth,
            dayKey,
            patientName,
            therapistKey: therapist.key,
            therapistName: therapist.title,
            department: therapist.department || 'Therapy',
            timeSlot,
            status: existing ? existing.status : 'unmarked',
            isRemoved: false, // Ensure active
            markedAt: existing?.markedAt,
            markedBy: existing?.markedBy,
            lastModifiedBy: currentUser.name,
            syncStatus: 'pending',
            updatedAt: nowIso,
          };
          syncedCount++;
        }
      });
    });

    const nextRecords = { ...records, ...updates };
    const auditEntry: AuditLogEntry = {
      id: generateUUID(),
      timestamp: nowIso,
      formattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) + ', Today',
      userName: currentUser.name,
      userRole: currentUser.role,
      userDept: currentUser.dept || 'All',
      actionType: 'PATIENT_ADDED',
      title: `Auto-Enrolled ${syncedCount} Roster Patients`,
      details: `Auto-enrolled and synced all ${syncedCount} weekly schedule slot patients for ${activeDayInfo?.fullDateLabel} by ${currentUser.name}`,
    };
    saveUpdatedRecords(nextRecords, auditEntry, Object.values(updates));
    setShowRemovedSessions(false);
    onShowToast(`Auto-enrolled & synced ${syncedCount} patients from schedule slots!`, 'success');
  };

  // Navigate months
  const handlePrevMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const yr = prevDate.getFullYear();
    const mo = String(prevDate.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${yr}-${mo}`);
  };

  const handleNextMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const nextDate = new Date(y, m, 1);
    const yr = nextDate.getFullYear();
    const mo = String(nextDate.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${yr}-${mo}`);
  };

  // Monthly stats calculations
  const monthStats = useMemo(() => {
    const sundaysCount = monthDays.filter((d) => d.isSunday).length;
    const workingDaysCount = monthDays.length - sundaysCount;

    // Filter records for this month
    const monthRecords = (Object.values(records) as PatientAttendanceRecord[]).filter((r) => r.month === selectedMonth);
    const presentCount = monthRecords.filter((r) => r.status === 'present').length;
    const absentCount = monthRecords.filter((r) => r.status === 'absent').length;
    const excusedCount = monthRecords.filter((r) => r.status === 'excused').length;

    // Day specific counts
    const dayPresent = daySessions.filter((s) => s.status === 'present').length;
    const dayAbsent = daySessions.filter((s) => s.status === 'absent').length;
    const dayExcused = daySessions.filter((s) => s.status === 'excused').length;
    const dayUnmarked = daySessions.filter((s) => s.status === 'unmarked').length;

    return {
      totalDays: monthDays.length,
      sundaysCount,
      workingDaysCount,
      monthPresent: presentCount,
      monthAbsent: absentCount,
      monthExcused: excusedCount,
      dayTotal: daySessions.length,
      dayPresent,
      dayAbsent,
      dayExcused,
      dayUnmarked,
    };
  }, [monthDays, records, selectedMonth, daySessions]);

  // Export CSV
  const handleExportCsv = () => {
    const monthRecords = (Object.values(records) as PatientAttendanceRecord[]).filter((r) => r.month === selectedMonth);
    if (monthRecords.length === 0 && daySessions.length === 0) {
      onShowToast('No attendance records found for this month.', 'warning');
      return;
    }

    // Combine daySessions and all month records
    const combinedMap: Record<string, PatientAttendanceRecord> = { ...(records || {}) };
    (daySessions || []).forEach((s) => {
      if (s?.id) combinedMap[s.id] = s;
    });

    const exportList = Object.values(combinedMap).filter((r) => r && r.month === selectedMonth);

    let csv = 'Date,Day,Patient Name,Therapist,Department,Time Slot,Attendance Status,Marked At,Marked By\n';
    (exportList || []).forEach((r) => {
      if (!r) return;
      csv += `"${r.date}","${r.dayKey?.toUpperCase()}","${r.patientName}","${r.therapistName}","${r.department}","${r.timeSlot}","${r.status?.toUpperCase() || ''}","${r.markedAt || ''}","${r.markedBy || ''}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `TherapyHub_Patient_Attendance_${selectedMonth}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    onShowToast('Patient Attendance CSV exported successfully!', 'success');
  };

  // Print Patient Attendance Sheet
  const handlePrint = () => {
    window.print();
  };

  // Themes
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  const cardBg = isWarmLinen
    ? 'bg-[#fcfbf7] border-[#e2ddd1] text-stone-900 shadow-sm'
    : isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : isObsidian
    ? 'bg-neutral-900 border-neutral-800 text-white shadow-xl'
    : isEmerald
    ? 'bg-[#061b15]/95 border-[#15463b] text-white shadow-xl'
    : isSapphire
    ? 'bg-[#091129]/95 border-indigo-950/80 text-white shadow-xl'
    : isAmethyst
    ? 'bg-[#140b22]/95 border-purple-950/80 text-white shadow-xl'
    : isNordic
    ? 'bg-[#151f30]/95 border-slate-700/60 text-slate-100 shadow-xl'
    : 'bg-slate-900/95 border-slate-800 text-white shadow-xl';

  const innerBoxBg = isWarmLinen
    ? 'bg-[#f4f1ea] border-[#e2ddd1]'
    : isLight
    ? 'bg-slate-50 border-slate-200'
    : isObsidian
    ? 'bg-black border-neutral-800'
    : isEmerald
    ? 'bg-[#03130f] border-[#15463b]/70'
    : isSapphire
    ? 'bg-[#060c20] border-indigo-900/40'
    : isAmethyst
    ? 'bg-[#0e071a] border-purple-900/40'
    : isNordic
    ? 'bg-[#0d1624] border-slate-700/40'
    : 'bg-slate-950 border-slate-800/80';

  const inputBg = isWarmLinen
    ? 'bg-white border-[#dcd7cb] text-stone-900 focus:border-emerald-600'
    : isLight
    ? 'bg-white border-slate-300 text-slate-800 focus:border-sky-500'
    : isObsidian
    ? 'bg-black border-neutral-800 text-neutral-100 focus:border-amber-400'
    : isEmerald
    ? 'bg-[#041410] border-[#15463b] text-emerald-100 focus:border-emerald-400'
    : isSapphire
    ? 'bg-[#060d24] border-indigo-800/60 text-indigo-100 focus:border-cyan-400'
    : isAmethyst
    ? 'bg-[#10081e] border-purple-800/60 text-purple-100 focus:border-pink-400'
    : isNordic
    ? 'bg-[#0e1826] border-slate-700 text-slate-100 focus:border-cyan-400'
    : 'bg-slate-950 border-slate-800 text-slate-100 focus:border-cyan-400';

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. Header Banner */}
      <div
        className={`rounded-3xl p-5 sm:p-6 text-white shadow-xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
          isLight
            ? 'bg-gradient-to-r from-teal-700 to-cyan-800 border-teal-600'
            : isEmerald
            ? 'bg-gradient-to-r from-[#0d473a] to-[#042018] border-[#185e4e]'
            : isSapphire
            ? 'bg-gradient-to-r from-indigo-900 to-blue-950 border-indigo-800'
            : isAmethyst
            ? 'bg-gradient-to-r from-purple-950 to-[#220935] border-purple-800/50'
            : isNordic
            ? 'bg-gradient-to-r from-slate-800 to-[#122033] border-slate-700'
            : 'bg-gradient-to-r from-teal-950 via-slate-900 to-cyan-950 border-slate-800'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="p-1.5 rounded-2xl bg-white shadow-md border border-white/20 flex items-center justify-center shrink-0 w-fit">
            <img
              src="/therapy-hub-logo.jpg"
              alt="Therapy Hub"
              referrerPolicy="no-referrer"
              className="h-12 w-auto object-contain rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-0.5 bg-white/10 backdrop-blur-md rounded-full text-xs font-semibold text-cyan-200 border border-white/10 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>Therapy Hub PECHS Campus</span>
              </span>
              <span className="px-3 py-0.5 bg-emerald-500/20 backdrop-blur-md rounded-full text-xs font-bold text-emerald-300 border border-emerald-400/30">
                Patient Session Attendance Portal
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Patient Attendance Register
            </h2>
            <p className="text-xs text-slate-300 font-medium">
              Daily & monthly session tracking (Present / Absent / Excused) with Sunday auto-detection.
            </p>
          </div>
        </div>

        {/* Month Selector Controls */}
        <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-md border border-white/15 p-1.5 rounded-2xl w-full sm:w-auto justify-between sm:justify-start">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-2 hover:bg-white/10 rounded-xl transition-colors cursor-pointer text-white"
            title="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center px-1">
            <div className="text-[9px] uppercase font-bold text-cyan-200 tracking-wider">
              Select Month
            </div>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-black/40 text-white font-black text-xs font-mono rounded-lg px-2 py-0.5 border border-white/20 focus:outline-none cursor-pointer"
            >
              {PRESET_MONTHS.map((m) => (
                <option key={m.value} value={m.value} className="bg-slate-900 text-white font-sans font-bold">
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-2 hover:bg-white/10 rounded-xl transition-colors cursor-pointer text-white"
            title="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedMonth(getCurrentYearMonth())}
            className="hidden sm:inline-flex text-[10px] font-bold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 px-2 py-1 rounded-lg border border-cyan-400/30 transition-colors cursor-pointer"
            title="Jump to current month"
          >
            {getMonthShortButtonLabel(getCurrentYearMonth())}
          </button>
        </div>
      </div>

      {/* Role / Department Banner & Admin Dept Filters */}
      {!isAdmin ? (
        <div
          className={`rounded-2xl p-3.5 flex items-center justify-between gap-3 flex-wrap border ${
            isLight
              ? 'bg-sky-50 border-sky-200 text-slate-900'
              : 'bg-gradient-to-r from-blue-950/60 via-slate-900/80 to-cyan-950/60 border-cyan-500/30 text-white'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center font-black text-sm shrink-0 ${
                isLight
                  ? 'bg-cyan-100 border-cyan-300 text-cyan-800'
                  : 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
              }`}
            >
              {staffDeptCode}
            </div>
            <div>
              <div className={`text-xs font-black flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <span>Staff Portal: {getDeptDisplayName(staffDeptCode)}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full border font-mono ${
                    isLight
                      ? 'bg-cyan-100 text-cyan-800 border-cyan-300'
                      : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                  }`}
                >
                  Department Access Only
                </span>
              </div>
              <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-cyan-200/80'}`}>
                Logged in as <strong className={isLight ? 'text-slate-900' : 'text-white'}>{currentUser.name}</strong>. You can only view, check, and mark attendance for <strong>{staffDeptCode}</strong> patients. Other department schedules remain protected.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <span
            className={`text-[11px] font-bold uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1 ${
              isLight ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            <Filter className={`w-3.5 h-3.5 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
            <span>Filter Dept:</span>
          </span>
          {(['ALL', 'OT', 'ST', 'BT', 'PT', 'RT'] as const).map((dCode) => (
            <button
              key={dCode}
              type="button"
              onClick={() => {
                setSelectedDeptFilter(dCode);
                setSelectedTherapistKey('all');
              }}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedDeptFilter === dCode
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                  : isLight
                  ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/60'
              }`}
            >
              {dCode === 'ALL' ? 'All Departments' : `${dCode} (${getDeptDisplayName(dCode).split(' ')[0]})`}
            </button>
          ))}
        </div>
      )}

      {/* 2. Top Monthly Metrics & Highlights */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
        <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${isLight ? 'bg-cyan-50 text-cyan-600 border-cyan-200' : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'}`}>
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Month Days</div>
            <div className="text-xl sm:text-2xl font-black">
              {monthStats.totalDays} Days{' '}
              <span className={`text-xs font-semibold font-mono ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
                ({monthStats.workingDaysCount} Mon-Sat)
              </span>
            </div>
          </div>
        </div>

        <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${isLight ? 'bg-purple-50 text-purple-600 border-purple-200' : 'bg-purple-500/10 text-purple-400 border-purple-500/20'}`}>
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Sundays (Off)</div>
            <div className={`text-xl sm:text-2xl font-black ${isLight ? 'text-purple-700' : 'text-purple-300'}`}>
              {monthStats.sundaysCount} Sundays{' '}
              <span className={`text-xs font-normal ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>(Clinic Closed)</span>
            </div>
          </div>
        </div>

        <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${isLight ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Present (Sessions)</div>
            <div className={`text-xl sm:text-2xl font-black ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
              {monthStats.monthPresent}{' '}
              <span className={`text-xs font-normal ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                ({monthStats.dayPresent} Today)
              </span>
            </div>
          </div>
        </div>

        <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${isLight ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'}`}>
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Absents / Excused</div>
            <div className={`text-xl sm:text-2xl font-black ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
              {monthStats.monthAbsent + monthStats.monthExcused}{' '}
              <span className={`text-xs font-normal ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                ({monthStats.dayAbsent + monthStats.dayExcused} Today)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Horizontal Calendar Date Strip (Auto-marked Sundays & Days) */}
      <div className={`${cardBg} rounded-3xl p-4 sm:p-5 border space-y-3`}>
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
          <div className="flex items-center gap-2">
            <Calendar className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
            <h3 className="text-sm font-bold">Select Date ({getMonthLabel(selectedMonth)})</h3>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className={`flex items-center gap-1.5 font-semibold ${isLight ? 'text-purple-700' : 'text-purple-300'}`}>
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block" />
              Sunday (Clinic Off)
            </span>
            <span className={`flex items-center gap-1.5 font-semibold ml-2 ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 inline-block" />
              Mon-Sat Sessions
            </span>
          </div>
        </div>

        {/* Scrollable Date Chips */}
        <div className="overflow-x-auto pb-2 pt-1 flex gap-2 no-scrollbar tabular-nums">
          {monthDays.map((d) => {
            const isSelected = d.dateStr === selectedDate;
            const isSunday = d.isSunday;

            return (
              <button
                key={d.dateStr}
                type="button"
                onClick={() => setSelectedDate(d.dateStr)}
                className={`flex-shrink-0 min-w-[64px] sm:min-w-[72px] py-2 px-2.5 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 text-center ${
                  isSelected
                    ? 'bg-gradient-to-b from-cyan-600 to-blue-600 text-white border-cyan-400 shadow-lg ring-2 ring-cyan-400/40'
                    : isSunday
                    ? isLight
                      ? 'bg-purple-50 border-purple-200 text-purple-900 hover:bg-purple-100'
                      : 'bg-purple-950/40 border-purple-800/60 text-purple-200 hover:bg-purple-900/40'
                    : isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span
                  className={`text-[10px] uppercase font-bold ${
                    isSelected
                      ? 'text-white'
                      : isSunday
                      ? isLight
                        ? 'text-purple-700'
                        : 'text-purple-300'
                      : isLight
                      ? 'text-slate-500'
                      : 'text-slate-400'
                  }`}
                >
                  {d.dayOfWeek}
                </span>
                <span className="text-base sm:text-lg font-black font-mono">
                  {d.dayNum}
                </span>
                {isSunday ? (
                  <span
                    className={`text-[9px] font-bold px-1 rounded-sm ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : isLight
                        ? 'text-purple-700 bg-purple-100'
                        : 'text-purple-300 bg-purple-900/60'
                    }`}
                  >
                    OFF
                  </span>
                ) : (
                  <span
                    className={`text-[9px] font-mono ${
                      isSelected ? 'text-cyan-100' : isLight ? 'text-cyan-700 font-semibold' : 'text-cyan-300'
                    }`}
                  >
                    Open
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Main Sessions Register & Actions */}
      <div className={`${cardBg} rounded-3xl p-5 sm:p-6 border space-y-5`}>
        {/* Controls Bar */}
        <div className={`flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b pb-4 ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-black tracking-tight">
                {activeDayInfo?.fullDateLabel}
              </h3>
              {activeDayInfo?.isSunday ? (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    isLight
                      ? 'bg-purple-100 text-purple-800 border-purple-300'
                      : 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                  }`}
                >
                  Sunday - Weekly Holiday
                </span>
              ) : (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    isLight
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  Clinical Working Day ({daySessions.length} Sessions)
                </span>
              )}
            </div>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Attendance records for this date. Click P (Present), A (Absent), or E (Excused) to mark.
            </p>
          </div>

          {/* Action Buttons & Filters */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            {/* Search */}
            <div className="relative flex-grow sm:flex-grow-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search patient..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`pl-8 pr-3 py-1.5 ${inputBg} border rounded-xl text-xs w-full sm:w-40`}
              />
            </div>

            {/* Filter Therapist */}
            <select
              value={selectedTherapistKey}
              onChange={(e) => setSelectedTherapistKey(e.target.value)}
              className={`px-3 py-1.5 ${inputBg} border rounded-xl text-xs font-semibold`}
            >
              <option value="all">
                {isAdmin
                  ? selectedDeptFilter === 'ALL'
                    ? 'All Therapists'
                    : `All ${selectedDeptFilter} Therapists`
                  : `All ${staffDeptCode} Therapists`}
              </option>
              {availableTherapists.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.title} {isAdmin ? `(${t.department || 'Therapy'})` : ''}
                </option>
              ))}
            </select>

            {/* Filter Status */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className={`px-3 py-1.5 ${inputBg} border rounded-xl text-xs`}
            >
              <option value="all">All Status</option>
              <option value="present">Present Only</option>
              <option value="absent">Absent Only</option>
              <option value="excused">Excused Only</option>
              <option value="unmarked">Unmarked Only</option>
            </select>

            {/* Mark All Present */}
            {!activeDayInfo?.isSunday && daySessions.length > 0 && (
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Mark all sessions for today as Present"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark All Present</span>
              </button>
            )}

            {/* Add Walk-in / Extra Patient (Employees & Admins) */}
            {!activeDayInfo?.isSunday && (
              <button
                type="button"
                onClick={() => setIsAddSessionOpen(true)}
                className="bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Add a new patient session"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Patient</span>
              </button>
            )}

            {/* Auto-Sync All Patients from Schedule Slots */}
            {!activeDayInfo?.isSunday && (
              <button
                type="button"
                onClick={handleAutoSyncSlotPatients}
                className={`border text-xs font-bold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer ${
                  isLight
                    ? 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                    : 'bg-cyan-950/80 hover:bg-cyan-900/90 text-cyan-300 border-cyan-500/40'
                }`}
                title="Auto-enroll and synchronize all patient appointments from schedule slots for this day"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                <span>Auto-Sync from Slots</span>
              </button>
            )}

            {/* Bulk Restore Button when Removed Sessions Exist */}
            {removedTodayCount > 0 && (
              <button
                type="button"
                onClick={handleRestoreAllRemovedForToday}
                className={`border text-xs font-bold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer ${
                  isLight
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-emerald-950/80 hover:bg-emerald-900/90 text-emerald-300 border-emerald-500/40'
                }`}
                title="Restore all removed patient sessions for this day"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                <span>Restore All ({removedTodayCount})</span>
              </button>
            )}

            {/* Toggle Show Removed Sessions */}
            {removedTodayCount > 0 && (
              <button
                type="button"
                onClick={() => setShowRemovedSessions((prev) => !prev)}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                  showRemovedSessions
                    ? isLight
                      ? 'bg-rose-50 text-rose-700 border-rose-300 shadow-sm'
                      : 'bg-rose-950/80 text-rose-300 border-rose-500/50 shadow-sm'
                    : isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
                title="Show or hide removed patient sessions"
              >
                {showRemovedSessions ? (
                  <EyeOff className={`w-3.5 h-3.5 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                ) : (
                  <Eye className={`w-3.5 h-3.5 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                )}
                <span>{showRemovedSessions ? 'Hide Removed' : `Removed (${removedTodayCount})`}</span>
              </button>
            )}

            {/* Change Log / Audit Trail Button */}
            {onOpenAuditLog && (
              <button
                type="button"
                onClick={onOpenAuditLog}
                className={`border text-xs font-bold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-xs ${
                  isLight
                    ? 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-300'
                    : 'bg-cyan-950/80 hover:bg-cyan-900/80 text-cyan-300 border-cyan-500/40'
                }`}
                title="View who made changes across web/app"
              >
                <History className={`w-3.5 h-3.5 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
                <span className="hidden sm:inline">Change Log</span>
                {auditLogs.length > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 bg-cyan-600 text-white font-black text-[10px] rounded-full">
                    {auditLogs.length}
                  </span>
                )}
              </button>
            )}

            {/* Patient Attendance Report Generation (PDF Summary) */}
            <button
              type="button"
              onClick={() => {
                setSelectedReportPatient('');
                setIsReportModalOpen(true);
              }}
              className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
              title="Generate downloadable PDF summary of patient attendance history"
            >
              <FileText className="w-3.5 h-3.5 text-cyan-100" />
              <span>Patient Report (PDF)</span>
            </button>

            {/* Export CSV */}
            <button
              type="button"
              onClick={handleExportCsv}
              className={`border text-xs font-semibold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Month CSV</span>
            </button>

            {/* Print Sheet */}
            <button
              type="button"
              onClick={handlePrint}
              className={`border text-xs font-semibold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print Sheet</span>
            </button>
          </div>
        </div>

        {/* 5. Sessions List or Sunday Banner */}
        {activeDayInfo?.isSunday ? (
          <div
            className={`py-12 px-6 rounded-3xl border text-center space-y-3 ${
              isLight ? 'border-purple-200 bg-purple-50' : 'border-purple-800/40 bg-purple-950/20'
            }`}
          >
            <div
              className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center border ${
                isLight
                  ? 'bg-purple-100 text-purple-700 border-purple-200'
                  : 'bg-purple-500/10 text-purple-300 border-purple-500/20'
              }`}
            >
              <Calendar className="w-7 h-7" />
            </div>
            <h4 className={`text-xl font-black ${isLight ? 'text-purple-900' : 'text-purple-200'}`}>
              Sunday — Clinic Closed (Weekly Holiday)
            </h4>
            <p className={`text-xs max-w-md mx-auto ${isLight ? 'text-purple-700' : 'text-purple-300/80'}`}>
              No regular therapy sessions are scheduled on Sundays. All Sunday dates in {getMonthLabel(selectedMonth)} are automatically accounted for as clinic holidays in reports and payroll.
            </p>
          </div>
        ) : daySessions.length === 0 && removedTodayCount > 0 ? (
          <div
            className={`py-10 px-6 rounded-3xl border text-center space-y-4 ${
              isLight ? 'border-amber-300 bg-amber-50' : 'border-amber-500/40 bg-amber-950/20'
            }`}
          >
            <div
              className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center border ${
                isLight
                  ? 'bg-amber-100 text-amber-700 border-amber-300'
                  : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
              }`}
            >
              <AlertCircle className={`w-6 h-6 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
            </div>
            <div>
              <h4 className={`text-base font-bold ${isLight ? 'text-amber-900' : 'text-amber-200'}`}>
                {removedTodayCount} Enrolled Patient Sessions Are In the Removed List
              </h4>
              <p className={`text-xs max-w-lg mx-auto mt-1 ${isLight ? 'text-amber-800' : 'text-amber-300/80'}`}>
                Patients are booked in clinical slots for {activeDayInfo?.dayOfWeek}, but their attendance records for {activeDayInfo?.fullDateLabel} were previously marked as removed. Click below to instantly restore all enrolled patients to active attendance.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleRestoreAllRemovedForToday}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-4 rounded-xl text-xs flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore All {removedTodayCount} Enrolled Sessions</span>
              </button>
              <button
                type="button"
                onClick={handleAutoSyncSlotPatients}
                className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-4 rounded-xl text-xs flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Auto-Enroll All Patients from Slots</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRemovedSessions(true)}
                className={`font-bold py-2 px-3 rounded-xl text-xs flex items-center gap-1.5 border cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
              >
                <Eye className={`w-3.5 h-3.5 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                <span>View Removed ({removedTodayCount})</span>
              </button>
            </div>
          </div>
        ) : daySessions.length === 0 ? (
          <div
            className={`py-12 px-6 rounded-3xl border text-center space-y-4 ${
              isLight ? 'border-slate-200 bg-slate-50 text-slate-600' : 'border-slate-800/50 bg-slate-950/40 text-slate-400'
            }`}
          >
            <Users className="w-10 h-10 mx-auto opacity-30 text-slate-400" />
            <div>
              <h4 className={`text-base font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                No Patient Sessions Found for this Day
              </h4>
              <p className="text-xs max-w-md mx-auto mt-1">
                No patients are booked in the weekly clinical roster for {activeDayInfo?.dayOfWeek}. When you enter a patient into any therapist slot in the Schedules tab, they will automatically appear here.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleAutoSyncSlotPatients}
                className={`border font-bold py-2 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer ${
                  isLight
                    ? 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-cyan-800/60'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Auto-Enroll All Patients from Schedule Slots</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAddSessionOpen(true)}
                className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Walk-In Patient</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Desktop Table View */}
            <div className={`hidden md:block overflow-x-auto rounded-2xl border ${isLight ? 'border-slate-200' : 'border-slate-800/60'}`}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={`font-bold uppercase tracking-wider text-[11px] border-b ${
                      isLight ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-slate-800/60 text-slate-400 border-slate-800'
                    }`}
                  >
                    <th className="p-3 w-12 text-center">#</th>
                    <th className="p-3">Patient Name</th>
                    <th className="p-3">Therapist & Dept</th>
                    <th className="p-3">Session Timing</th>
                    <th className="p-3">Attendance Status</th>
                    <th className="p-3 text-center">Quick Mark</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y font-medium ${isLight ? 'divide-slate-200' : 'divide-slate-800/40'}`}>
                  {daySessions.map((session, idx) => {
                    const isPresent = session.status === 'present';
                    const isAbsent = session.status === 'absent';
                    const isExcused = session.status === 'excused';
                    const isRemoved = !!session.isRemoved;

                    return (
                      <tr
                        key={session.id}
                        className={`transition-colors ${
                          isRemoved
                            ? isLight
                              ? 'bg-rose-50/80 opacity-75 hover:bg-rose-100/70'
                              : 'bg-rose-950/30 opacity-70 hover:bg-rose-950/40'
                            : isLight
                            ? 'hover:bg-slate-50'
                            : 'hover:bg-slate-800/20'
                        }`}
                      >
                        <td className={`p-3 text-center font-mono font-bold tabular-nums ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          {idx + 1}
                        </td>
                        <td className="p-3">
                          <div
                            className={`font-black text-sm ${
                              isRemoved
                                ? isLight
                                  ? 'line-through text-rose-700'
                                  : 'line-through text-rose-300'
                                : isLight
                                ? 'text-slate-900'
                                : 'text-slate-100'
                            }`}
                          >
                            {session.patientName}
                          </div>
                          {session.notes && (
                            <div className={`text-[11px] italic ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              {session.notes}
                            </div>
                          )}
                          {/* Attribution Badges */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {session.addedBy && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                  isLight
                                    ? 'bg-cyan-50 border-cyan-200 text-cyan-800'
                                    : 'bg-cyan-950/70 border-cyan-800/60 text-cyan-300'
                                }`}
                              >
                                Added by {session.addedBy}
                              </span>
                            )}
                            {session.markedBy && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                  isLight
                                    ? 'bg-slate-100 border-slate-200 text-slate-700'
                                    : 'bg-slate-800 border-slate-700 text-slate-300'
                                }`}
                              >
                                Marked by {session.markedBy} {session.markedAt ? `(${session.markedAt})` : ''}
                              </span>
                            )}
                            {isRemoved && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${
                                  isLight
                                    ? 'bg-rose-100 border-rose-300 text-rose-800'
                                    : 'bg-rose-900/60 border-rose-700/60 text-rose-200'
                                }`}
                              >
                                Removed by {session.removedBy || 'Staff'}
                              </span>
                            )}
                            {session.syncStatus === 'pending' && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border font-bold ${
                                  isLight
                                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                                    : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                }`}
                                title="Saved locally offline — queued for cloud sync"
                              >
                                <CloudOff className="w-2.5 h-2.5" />
                                <span>Pending Sync</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className={`font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                            {session.therapistName}
                          </div>
                          <div className={`text-[11px] font-semibold ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
                            {session.department}
                          </div>
                        </td>
                        <td className={`p-3 font-mono font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          {session.timeSlot}
                        </td>
                        <td className="p-3">
                          {isRemoved ? (
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border ${
                                isLight
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              }`}
                            >
                              <span className="w-2 h-2 rounded-full bg-rose-500" />
                              <span>Removed</span>
                            </span>
                          ) : (
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border ${
                                isPresent
                                  ? isLight
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                  : isAbsent
                                  ? isLight
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                                  : isExcused
                                  ? isLight
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                  : isLight
                                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                                  : 'bg-slate-800 text-slate-400 border-slate-700'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  isPresent
                                    ? 'bg-emerald-500'
                                    : isAbsent
                                    ? 'bg-rose-500'
                                    : isExcused
                                    ? 'bg-amber-500'
                                    : 'bg-slate-400'
                                }`}
                              />
                              <span>
                                {isPresent
                                  ? 'Present ✓'
                                  : isAbsent
                                  ? 'Absent ✗'
                                  : isExcused
                                  ? 'Excused / Rescheduled'
                                  : 'Unmarked'}
                              </span>
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {!isRemoved ? (
                            <div
                              className={`inline-flex items-center gap-1.5 p-1 rounded-xl border ${
                                isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/80 border-slate-800'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSetStatus(session, 'present')}
                                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                                  isPresent
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : isLight
                                    ? 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-100/70'
                                    : 'text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/10'
                                }`}
                                title="Mark Present (P)"
                              >
                                P
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetStatus(session, 'absent')}
                                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                                  isAbsent
                                    ? 'bg-rose-600 text-white shadow-sm'
                                    : isLight
                                    ? 'text-slate-600 hover:text-rose-700 hover:bg-rose-100/70'
                                    : 'text-slate-400 hover:text-rose-300 hover:bg-rose-500/10'
                                }`}
                                title="Mark Absent (A)"
                              >
                                A
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetStatus(session, 'excused')}
                                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                                  isExcused
                                    ? 'bg-amber-600 text-white shadow-sm'
                                    : isLight
                                    ? 'text-slate-600 hover:text-amber-700 hover:bg-amber-100/70'
                                    : 'text-slate-400 hover:text-amber-300 hover:bg-amber-500/10'
                                }`}
                                title="Mark Excused / Cancelled (E)"
                              >
                                E
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-500 italic">Session Removed</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {/* Report generation icon button */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedReportPatient(session.patientName);
                                setIsReportModalOpen(true);
                              }}
                              className={`p-1.5 rounded-xl border border-transparent transition-all cursor-pointer ${
                                isLight
                                  ? 'hover:bg-cyan-50 text-slate-500 hover:text-cyan-700 hover:border-cyan-200'
                                  : 'hover:bg-cyan-950/60 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/40'
                              }`}
                              title={`Generate PDF attendance report for ${session.patientName}`}
                            >
                              <FileText className="w-4 h-4" />
                            </button>

                            {isRemoved ? (
                              <button
                                type="button"
                                onClick={() => handleRestoreSession(session)}
                                className={`px-2.5 py-1 rounded-xl border font-bold text-xs inline-flex items-center gap-1 transition-all cursor-pointer ${
                                  isLight
                                    ? 'bg-cyan-50 hover:bg-cyan-100 border-cyan-300 text-cyan-800'
                                    : 'bg-cyan-950/80 hover:bg-cyan-900 border-cyan-500/40 text-cyan-300'
                                }`}
                                title="Restore this session"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Restore</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSessionToRemove(session)}
                                className={`p-1.5 rounded-xl border border-transparent transition-all cursor-pointer ${
                                  isLight
                                    ? 'hover:bg-rose-50 text-slate-500 hover:text-rose-700 hover:border-rose-200'
                                    : 'hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 hover:border-rose-500/40'
                                }`}
                                title="Remove patient session"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Touch-Friendly Card View */}
            <div className="md:hidden space-y-3">
              {daySessions.map((session) => {
                const isPresent = session.status === 'present';
                const isAbsent = session.status === 'absent';
                const isExcused = session.status === 'excused';
                const isRemoved = !!session.isRemoved;

                return (
                  <div
                    key={session.id}
                    className={`${innerBoxBg} border rounded-2xl p-4 space-y-3 shadow-md ${
                      isRemoved ? (isLight ? 'border-rose-300 bg-rose-50 opacity-85' : 'border-rose-500/40 bg-rose-950/20 opacity-80') : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className={`text-[11px] font-mono font-bold block mb-0.5 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
                          {session.timeSlot}
                        </span>
                        <h4
                          className={`text-base font-black ${
                            isRemoved
                              ? isLight
                                ? 'line-through text-rose-700'
                                : 'line-through text-rose-300'
                              : isLight
                              ? 'text-slate-900'
                              : 'text-slate-100'
                          }`}
                        >
                          {session.patientName}
                        </h4>
                        <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {session.therapistName} •{' '}
                          <span className={isLight ? 'text-cyan-700 font-semibold' : 'text-cyan-300'}>{session.department}</span>
                        </p>
                        {/* Attribution info */}
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {session.addedBy && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                isLight ? 'bg-cyan-50 border-cyan-200 text-cyan-800' : 'bg-cyan-950/70 border-cyan-800/60 text-cyan-300'
                              }`}
                            >
                              Added by {session.addedBy}
                            </span>
                          )}
                          {session.markedBy && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                isLight ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-slate-800 border-slate-700 text-slate-300'
                              }`}
                            >
                              Marked by {session.markedBy}
                            </span>
                          )}
                          {isRemoved && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded border font-bold ${
                                isLight ? 'bg-rose-100 border-rose-300 text-rose-800' : 'bg-rose-900/60 border-rose-700/60 text-rose-200'
                              }`}
                            >
                              Removed by {session.removedBy || 'Staff'}
                            </span>
                          )}
                        </div>
                      </div>

                      {isRemoved ? (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            isLight ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                          }`}
                        >
                          Removed
                        </span>
                      ) : (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border ${
                            isPresent
                              ? isLight
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : isAbsent
                              ? isLight
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                              : isExcused
                              ? isLight
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              : isLight
                              ? 'bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {isPresent ? 'Present ✓' : isAbsent ? 'Absent ✗' : isExcused ? 'Excused' : 'Unmarked'}
                        </span>
                      )}
                    </div>

                    {/* Touch Action Buttons (Minimum 44px height for mobile ergonomics) */}
                    {isRemoved ? (
                      <div className={`pt-2 border-t flex justify-end ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
                        <button
                          type="button"
                          onClick={() => handleRestoreSession(session)}
                          className={`min-h-[44px] py-2 px-4 rounded-xl font-bold text-xs border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isLight
                              ? 'bg-cyan-50 hover:bg-cyan-100 border-cyan-300 text-cyan-800'
                              : 'bg-cyan-950/80 hover:bg-cyan-900 border-cyan-500/40 text-cyan-300'
                          }`}
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>Restore Patient Session</span>
                        </button>
                      </div>
                    ) : (
                      <div className={`space-y-2 pt-1 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSetStatus(session, 'present')}
                            className={`min-h-[44px] py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              isPresent
                                ? 'bg-emerald-600 text-white shadow-md'
                                : isLight
                                ? 'bg-white hover:bg-emerald-50 text-slate-700 border border-slate-300'
                                : 'bg-slate-800/60 hover:bg-emerald-950 text-slate-300 border border-slate-700'
                            }`}
                          >
                            <UserCheck className={`w-4 h-4 ${isPresent ? 'text-white' : isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                            <span>Present</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetStatus(session, 'absent')}
                            className={`min-h-[44px] py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              isAbsent
                                ? 'bg-rose-600 text-white shadow-md'
                                : isLight
                                ? 'bg-white hover:bg-rose-50 text-slate-700 border border-slate-300'
                                : 'bg-slate-800/60 hover:bg-rose-950 text-slate-300 border border-slate-700'
                            }`}
                          >
                            <UserX className={`w-4 h-4 ${isAbsent ? 'text-white' : isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                            <span>Absent</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetStatus(session, 'excused')}
                            className={`min-h-[44px] py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              isExcused
                                ? 'bg-amber-600 text-white shadow-md'
                                : isLight
                                ? 'bg-white hover:bg-amber-50 text-slate-700 border border-slate-300'
                                : 'bg-slate-800/60 hover:bg-amber-950 text-slate-300 border border-slate-700'
                            }`}
                          >
                            <AlertCircle className={`w-4 h-4 ${isExcused ? 'text-white' : isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                            <span>Excused</span>
                          </button>
                        </div>

                        {/* Mobile Actions: Report & Remove */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReportPatient(session.patientName);
                              setIsReportModalOpen(true);
                            }}
                            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              isLight
                                ? 'text-cyan-700 hover:bg-cyan-50 border-cyan-200'
                                : 'text-cyan-300 hover:bg-cyan-950/40 border-cyan-500/30'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Report (PDF)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSessionToRemove(session)}
                            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              isLight
                                ? 'text-rose-700 hover:bg-rose-50 border-rose-200'
                                : 'text-rose-400 hover:bg-rose-950/40 border-rose-500/30'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Remove Session Confirmation Dialog */}
      {sessionToRemove && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className={`${cardBg} rounded-3xl p-6 border border-rose-500/40 max-w-md w-full space-y-4 shadow-2xl animate-in zoom-in-95 duration-200`}
          >
            <div className={`flex items-center gap-3 ${isLight ? 'text-rose-600' : 'text-rose-400'}`}>
              <div className="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  Remove Patient Session?
                </h3>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Logged in audit trail with your name ({currentUser.name})
                </p>
              </div>
            </div>

            <div className={`${innerBoxBg} p-3.5 rounded-2xl border space-y-1.5 text-xs ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
              <div className="flex justify-between">
                <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Patient:</span>
                <span className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{sessionToRemove.patientName}</span>
              </div>
              <div className="flex justify-between">
                <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Therapist:</span>
                <span className={`font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{sessionToRemove.therapistName}</span>
              </div>
              <div className="flex justify-between">
                <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Time & Date:</span>
                <span className={`font-mono font-semibold ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
                  {sessionToRemove.timeSlot} ({activeDayInfo?.fullDateLabel})
                </span>
              </div>
            </div>

            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Are you sure you want to remove this patient session? This action will be automatically synchronized across all online clients and recorded in the audit trail.
            </p>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSessionToRemove(null)}
                className={`flex-1 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLight
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemove}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shadow-md flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Confirm Remove</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Session Modal */}
      {isAddSessionOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className={`${cardBg} rounded-3xl p-6 border max-w-md w-full space-y-4 shadow-2xl animate-in zoom-in-95 duration-200`}
          >
            <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
              <h3 className="text-base font-bold flex items-center gap-2">
                <Plus className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                <span>Add Patient Session</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsAddSessionOpen(false)}
                className={`p-1 rounded-lg cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white'}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddManualSession} className="space-y-3 text-xs">
              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Selected Date
                </label>
                <input
                  type="text"
                  disabled
                  value={activeDayInfo?.fullDateLabel}
                  className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs opacity-75`}
                />
              </div>

              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Patient Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ali Ahmed"
                  value={manualPatientName}
                  onChange={(e) => setManualPatientName(e.target.value)}
                  className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-bold`}
                  autoFocus
                />
              </div>

              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Assigned Therapist
                </label>
                <select
                  value={manualTherapistKey}
                  onChange={(e) => setManualTherapistKey(e.target.value)}
                  className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-semibold`}
                >
                  {availableTherapists.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.title} ({t.department || 'Therapist'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Session Timing
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 11:15 AM - 12:00 PM"
                  value={manualTime}
                  onChange={(e) => setManualTime(e.target.value)}
                  className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-mono`}
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddSessionOpen(false)}
                  className={`flex-1 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer shadow-md"
                >
                  Save Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Patient Attendance Report Generator Modal */}
      <PatientReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        currentUser={currentUser}
        theme={theme}
        records={records}
        schedules={schedules}
        initialPatientName={selectedReportPatient}
        onShowToast={onShowToast}
      />
    </div>
  );
};
