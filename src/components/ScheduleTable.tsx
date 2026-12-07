import React, { useState, useMemo } from 'react';
import {
  Clock,
  Plus,
  Trash2,
  Coffee,
  Search,
  Building2,
  Sparkles,
  Grid,
  Columns,
  Layers,
  Edit3,
  UserCog,
  Zap,
  Check,
  X,
  Calendar,
  LayoutGrid,
  CheckCircle2,
  AlertCircle,
  Clock3,
  UserX,
  AlertTriangle,
  CloudOff,
  MessageCircle,
  Copy,
  KeyRound,
} from 'lucide-react';
import {
  TherapistSchedule,
  DayKey,
  DAYS_LIST,
  PortalTheme,
  BorderStyle,
  ScheduleSlot,
  SlotOffStatus,
  ClientProfile,
  DualReceiptRecord,
  UserAccount,
  normalizeBranchId,
} from '../types';
import {
  calculateNextSlotTime,
  getLastSlotTiming,
  getSlotTimeForDay,
  calculateNextSlotTimeForDay,
} from '../utils/scheduleUtils';
import { generateUUID } from '../utils/offlineStorage';
import {
  buildClientLiveSchedule,
  buildScheduleShareWhatsAppMessage,
  buildWhatsAppUrl,
  copyTextToClipboard,
  findExistingGrnForClient,
  normalizeGrn,
} from '../utils/grnUtils';

interface MatrixGridCellProps {
  slot: ScheduleSlot;
  slotIndex: number;
  dayKey: DayKey;
  isAdmin: boolean;
  onUpdateSlotCell: (slotIndex: number, day: DayKey, value: string) => void;
  onUpdateSlotDayTime?: (slotIndex: number, day: DayKey, newTime: string) => void;
  onOpenMarkOffModal?: (slotIndex: number, dayKey: DayKey, patientName: string, slotTime: string) => void;
  onUndoMarkOff?: (slotIndex: number, dayKey: DayKey) => void;
  colDividerClass: string;
  theme?: PortalTheme;
}

const MatrixGridCell: React.FC<MatrixGridCellProps> = ({
  slot,
  slotIndex,
  dayKey,
  isAdmin,
  onUpdateSlotCell,
  onUpdateSlotDayTime,
  onOpenMarkOffModal,
  onUndoMarkOff,
  colDividerClass,
  theme = 'executive',
}) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  const slotTime = getSlotTimeForDay(slot, dayKey);
  const patientName = slot[dayKey] || '';
  const isBreak = slot.isBreak || patientName.toUpperCase().includes('BREAK');
  const isBooked = !!patientName.trim() && !isBreak;
  const slotOffInfo = slot.slotOffStatus?.[dayKey];
  const isSlotOff = !!slotOffInfo?.isOff;

  const [localPatient, setLocalPatient] = useState(patientName);
  const [isEditingTime, setIsEditingTime] = useState(false);
  const [localTime, setLocalTime] = useState(slotTime);
  const [applyToAllDays, setApplyToAllDays] = useState(false);
  const [isSavedRecently, setIsSavedRecently] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const isFocusedRef = React.useRef(false);
  const isTimeFocusedRef = React.useRef(false);

  React.useEffect(() => {
    if (!isFocusedRef.current) {
      setLocalPatient(patientName);
    }
  }, [patientName]);

  React.useEffect(() => {
    if (!isTimeFocusedRef.current) {
      setLocalTime(slotTime);
    }
  }, [slotTime]);

  const handleCommitPatient = (valToSave?: string) => {
    const val = valToSave !== undefined ? valToSave : localPatient;
    if (val !== patientName) {
      onUpdateSlotCell(slotIndex, dayKey, val);
      setIsSavedRecently(true);
      setTimeout(() => setIsSavedRecently(false), 2000);
    }
  };

  const handleSaveTime = () => {
    if (localTime.trim()) {
      if (applyToAllDays) {
        // If applying to all days, update each day or pass through
        DAYS_LIST.forEach((d) => {
          if (onUpdateSlotDayTime) {
            onUpdateSlotDayTime(slotIndex, d.key, localTime.trim());
          }
        });
      } else {
        if (onUpdateSlotDayTime) {
          onUpdateSlotDayTime(slotIndex, dayKey, localTime.trim());
        }
      }
      setIsSavedRecently(true);
      setTimeout(() => setIsSavedRecently(false), 2000);
    }
    setIsEditingTime(false);
  };

  // Quick preset helper
  const handleSetPresetTime = (durationMins: number) => {
    const match = localTime.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (match) {
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const ampm = (match[3] || 'PM').toUpperCase();
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;

      const startDate = new Date(2026, 0, 1, h, m);
      const endDate = new Date(startDate.getTime() + durationMins * 60000);

      const format12 = (d: Date) => {
        let hours = d.getHours();
        const mins = String(d.getMinutes()).padStart(2, '0');
        const period = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        return `${String(hours).padStart(2, '0')}:${mins} ${period}`;
      };

      setLocalTime(`${format12(startDate)} - ${format12(endDate)}`);
    }
  };

  return (
    <td className={`p-2 sm:p-2.5 ${colDividerClass}`}>
      {/* 1. PRINT VIEW: Monday header, time underneath, patient name below */}
      <div className="hidden print:block p-1.5 border border-slate-900 bg-white">
        <div className="text-[10px] font-mono font-bold text-blue-900 mb-0.5">
          {slotTime}
        </div>
        <div className="text-xs font-black text-black">
          {patientName || (isBreak ? '☕ BREAK' : '-')}
        </div>
      </div>

      {/* 2. SCREEN VIEW: Interactive matrix cell with Drag & Drop intake */}
      <div
        onDragOver={(e) => {
          if (!isAdmin) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!isDragOver) setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          if (!isAdmin) return;
          e.preventDefault();
          setIsDragOver(false);
          let patientToAssign = '';
          try {
            const raw = e.dataTransfer.getData('application/therapy-waitlist');
            if (raw) {
              const parsed = JSON.parse(raw);
              patientToAssign = parsed.patientName || '';
            }
          } catch (err) {}
          if (!patientToAssign) {
            patientToAssign = e.dataTransfer.getData('text/plain');
          }
          if (patientToAssign && patientToAssign.trim()) {
            const name = patientToAssign.trim();
            setLocalPatient(name);
            handleCommitPatient(name);
          }
        }}
        className={`print:hidden rounded-xl border p-2 space-y-1.5 transition-all shadow-sm ${
          isDragOver
            ? isLight
              ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-300 scale-[1.02]'
              : 'border-cyan-400 bg-cyan-950/60 ring-2 ring-cyan-400/50 scale-[1.02]'
            : isLight
            ? 'border-slate-200 bg-slate-50/80 hover:border-slate-300'
            : isEmerald
            ? 'border-[#15463b] bg-[#051713]/80 hover:border-emerald-600/60'
            : isSapphire
            ? 'border-indigo-950/80 bg-[#060d24]/80 hover:border-indigo-600/60'
            : isAmethyst
            ? 'border-purple-950/80 bg-[#0e071c]/80 hover:border-purple-600/60'
            : isNordic
            ? 'border-slate-700/60 bg-[#0e1726]/80 hover:border-slate-600'
            : 'border-slate-800/80 bg-slate-950/60 hover:border-slate-700'
        }`}
      >
        {/* Cell Timing on Top with Custom Time Edit Option */}
        <div className={`flex items-center justify-between gap-1 text-[11px] font-mono font-bold ${
          isLight
            ? 'text-sky-700'
            : isEmerald
            ? 'text-emerald-300'
            : isAmethyst
            ? 'text-pink-300'
            : 'text-cyan-300'
        }`}>
          {isEditingTime ? (
            <div className={`flex flex-col gap-1.5 w-full p-2 rounded-lg border shadow-lg animate-in fade-in ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900 shadow-xl'
                : 'bg-slate-900 border-cyan-500/50 text-cyan-200'
            }`}>
              <div className="flex items-center justify-between text-[10px] uppercase font-bold">
                <span className={isLight ? 'text-sky-800' : 'text-cyan-200'}>Custom Slot Timing</span>
                <span className={`font-mono text-[9px] uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{dayKey}</span>
              </div>
              <input
                type="text"
                value={localTime}
                onChange={(e) => setLocalTime(e.target.value)}
                onFocus={() => {
                  isTimeFocusedRef.current = true;
                }}
                onBlur={() => {
                  isTimeFocusedRef.current = false;
                }}
                placeholder="e.g. 12:30 PM - 01:15 PM"
                className={`border rounded px-2 py-1 text-xs font-mono w-full focus:outline-none focus:ring-1 ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900 focus:ring-sky-500 focus:border-sky-500'
                    : 'bg-slate-950 border-cyan-400 text-cyan-200 focus:ring-cyan-400'
                }`}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveTime();
                  if (e.key === 'Escape') setIsEditingTime(false);
                }}
              />

              {/* Quick Presets */}
              <div className="flex items-center gap-1 text-[9px]">
                <button
                  type="button"
                  onClick={() => handleSetPresetTime(45)}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-800' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  45m
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPresetTime(30)}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-800' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  30m
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPresetTime(60)}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-800' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  60m
                </button>
                <button
                  type="button"
                  onClick={() => setLocalTime(slot.time)}
                  className={`px-1.5 py-0.5 rounded ml-auto cursor-pointer ${
                    isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-800' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                  title="Reset to row default time"
                >
                  Reset
                </button>
              </div>

              {/* Scope checkbox */}
              <label className={`flex items-center gap-1.5 text-[10px] cursor-pointer ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                <input
                  type="checkbox"
                  checked={applyToAllDays}
                  onChange={(e) => setApplyToAllDays(e.target.checked)}
                  className="rounded border-slate-400 text-sky-600 focus:ring-0"
                />
                <span>Apply to all days (Mon-Sat)</span>
              </label>

              {/* Actions */}
              <div className="flex items-center justify-end gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditingTime(false)}
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                    isLight ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveTime}
                  className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded flex items-center gap-1 shadow-sm cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Save Time</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div
                className={`flex items-center gap-1 group py-0.5 px-1 rounded transition-colors ${
                  isAdmin
                    ? isLight
                      ? 'cursor-pointer hover:bg-sky-100 hover:text-sky-900'
                      : 'cursor-pointer hover:bg-cyan-500/10 hover:text-cyan-200'
                    : ''
                }`}
                onClick={() => isAdmin && setIsEditingTime(true)}
                title={isAdmin ? 'Click to edit custom timing for this slot' : undefined}
              >
                <span>{slotTime}</span>
                {isAdmin && (
                  <Clock3 className={`w-3 h-3 transition-colors ${
                    isLight ? 'text-sky-600/70 group-hover:text-sky-700' : 'text-cyan-400/60 group-hover:text-cyan-300'
                  }`} />
                )}
              </div>
              <div className="flex items-center gap-1">
                {isAdmin && onOpenMarkOffModal && isBooked && !isBreak && !isSlotOff && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenMarkOffModal(slotIndex, dayKey, patientName, slotTime);
                    }}
                    className={`p-1 rounded transition-colors cursor-pointer ${
                      isLight
                        ? 'text-slate-500 hover:text-amber-700 hover:bg-amber-100'
                        : 'text-slate-400 hover:text-amber-300 hover:bg-amber-500/20'
                    }`}
                    title="Mark child Off / Absent for this slot"
                  >
                    <UserX className="w-3 h-3" />
                  </button>
                )}
                {slot.syncStatus === 'pending' && (
                  <span
                    className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded border font-sans ${
                      isLight
                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    }`}
                    title="Saved locally — pending cloud sync"
                  >
                    <CloudOff className="w-2.5 h-2.5 shrink-0" />
                    <span>Pending</span>
                  </span>
                )}
                {isSavedRecently && (
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded font-sans ${
                    isLight ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-emerald-500/20 text-emerald-300'
                  }`}>
                    Saved ✓
                  </span>
                )}
                {isBreak && (
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                    isLight ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    Break
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Patient Name below */}
        {isAdmin ? (
          <div className="relative">
            <input
              type="text"
              value={localPatient}
              onChange={(e) => setLocalPatient(e.target.value)}
              onFocus={() => {
                isFocusedRef.current = true;
              }}
              onBlur={() => {
                isFocusedRef.current = false;
                handleCommitPatient();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  isFocusedRef.current = false;
                  handleCommitPatient();
                  e.currentTarget.blur();
                }
              }}
              placeholder="Vacant / Click to assign"
              title="Type patient name to enroll into weekly schedule and daily Patient Attendance"
              className={`w-full rounded px-2 py-1 text-xs font-bold focus:outline-none transition-colors border ${
                isSlotOff
                  ? isLight
                    ? 'bg-rose-50 border-rose-300 text-rose-800 line-through'
                    : 'bg-rose-950/40 border-rose-500/50 text-rose-200 line-through'
                  : isLight
                  ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
                  : isEmerald
                  ? 'bg-[#03110e] border-emerald-900/60 text-emerald-100 focus:border-emerald-400 placeholder:text-emerald-700'
                  : isSapphire
                  ? 'bg-[#04081c] border-indigo-900/60 text-indigo-100 focus:border-cyan-400 placeholder:text-indigo-400/60'
                  : isAmethyst
                  ? 'bg-[#0a0414] border-purple-900/60 text-purple-100 focus:border-pink-400 placeholder:text-purple-400/60'
                  : isNordic
                  ? 'bg-[#0c1422] border-slate-700 text-slate-100 focus:border-cyan-400 placeholder:text-slate-500'
                  : 'bg-slate-900 border-slate-700/60 text-white focus:border-cyan-400 placeholder:text-slate-600'
              } ${
                isBreak
                  ? isLight
                    ? 'text-amber-800'
                    : 'text-amber-300'
                  : isBooked
                  ? isLight
                    ? 'text-slate-900 font-extrabold'
                    : 'text-white'
                  : isLight
                  ? 'text-slate-500'
                  : 'text-slate-400'
              }`}
            />
          </div>
        ) : (
          <div className={`text-xs font-bold ${
            isSlotOff
              ? isLight ? 'line-through text-rose-700' : 'line-through text-rose-300'
              : isLight ? 'text-slate-800' : 'text-slate-200'
          }`}>
            {patientName || <span className={`${isLight ? 'text-slate-400' : 'text-slate-600'} italic`}>Vacant</span>}
          </div>
        )}

        {/* Slot Off Status Banner */}
        {isSlotOff && (
          <div className={`mt-1.5 flex items-center justify-between gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${
            isLight
              ? 'bg-rose-50 border-rose-300 text-rose-800'
              : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
          }`}>
            <span className="truncate flex items-center gap-1" title={slotOffInfo?.reason || 'Absent'}>
              <UserX className={`w-2.5 h-2.5 shrink-0 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
              <span>OFF: {slotOffInfo?.reason || 'Absent'}</span>
            </span>
            {isAdmin && onUndoMarkOff && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUndoMarkOff(slotIndex, dayKey);
                }}
                className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[9px] shrink-0 font-bold cursor-pointer"
                title="Restore Child / Cancel Off"
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </td>
  );
};

interface ScheduleTableProps {
  schedule: TherapistSchedule;
  isAdmin: boolean;
  hideEmptyCells: boolean;
  onUpdateSlotTime: (slotIndex: number, newTime: string) => void;
  onUpdateSlotDayTime?: (slotIndex: number, day: DayKey, newTime: string) => void;
  onUpdateSlotCell: (slotIndex: number, day: DayKey, value: string) => void;
  onToggleBreak: (slotIndex: number) => void;
  onDeleteSlot: (slotIndex: number) => void;
  onUpdateShift: (newShift: string) => void;
  onOpenAddSlotModal: () => void;
  onAddSlot?: (slot: ScheduleSlot) => void;
  onAddSlotForDay?: (day: DayKey, customTime?: string, patientName?: string) => void;
  onToggleSlotOffStatus?: (slotIndex: number, day: DayKey, isOff: boolean, reason?: string) => void;
  onOpenEditProfile?: () => void;
  theme?: PortalTheme;
  clientProfiles?: Record<string, ClientProfile>;
  users?: Record<string, UserAccount>;
  receipts?: DualReceiptRecord[];
  onShowToast?: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export const ScheduleTable: React.FC<ScheduleTableProps> = ({
  schedule,
  isAdmin,
  hideEmptyCells,
  onUpdateSlotTime,
  onUpdateSlotDayTime,
  onUpdateSlotCell,
  onToggleBreak,
  onDeleteSlot,
  onUpdateShift,
  onOpenAddSlotModal,
  onAddSlot,
  onAddSlotForDay,
  onToggleSlotOffStatus,
  onOpenEditProfile,
  theme = 'executive',
  clientProfiles = {},
  users = {},
  receipts = [],
  onShowToast,
}) => {
  // View Layout: 'boxes' (Day Columns with Day -> Time -> Patient Name) vs 'matrix' (Full Matrix Grid)
  const [viewLayout, setViewLayout] = useState<'boxes' | 'matrix'>('boxes');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDayFilter, setSelectedDayFilter] = useState<'all' | DayKey>('all');
  const [isEditingShift, setIsEditingShift] = useState(false);
  const [shiftInput, setShiftInput] = useState(schedule?.shift || '');

  // Border Style State
  const [borderStyle, setBorderStyle] = useState<BorderStyle>('refined');

  // Mark Off / Absent Confirmation Modal State
  const [offModalState, setOffModalState] = useState<{
    isOpen: boolean;
    slotIndex: number;
    dayKey: DayKey;
    patientName: string;
    slotTime: string;
  } | null>(null);
  const [offReason, setOffReason] = useState('Fever / Sick');
  const [customOffReason, setCustomOffReason] = useState('');

  // WhatsApp Schedule Share Modal State
  const [shareModalStudent, setShareModalStudent] = useState<string | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [sharePhoneOverride, setSharePhoneOverride] = useState('');

  const enrolledStudentsList = useMemo(() => {
    const names = new Set<string>();
    (schedule?.slots || []).forEach((s) => {
      if (!s || s.isBreak) return;
      DAYS_LIST.forEach((d) => {
        const val = (s[d.key] || '').trim();
        if (val && !val.toUpperCase().includes('BREAK')) names.add(val);
      });
    });
    return Array.from(names).sort();
  }, [schedule?.slots]);

  const openShareModalFor = (studentName?: string) => {
    const chosen = studentName || enrolledStudentsList[0] || '';
    setShareModalStudent(chosen);
    const matchedGrn = findExistingGrnForClient(chosen, undefined, receipts, clientProfiles);
    const prof = matchedGrn ? clientProfiles[matchedGrn] : undefined;
    const rcptPhone = receipts.find((r) => normalizeGrn(r.grn || r.receiptNo) === matchedGrn)?.parentPhone;
    setSharePhoneOverride(prof?.phone || rcptPhone || '');
    setIsShareModalOpen(true);
  };

  const handleOpenMarkOff = (slotIndex: number, dayKey: DayKey, patientName: string, slotTime: string) => {
    setOffModalState({
      isOpen: true,
      slotIndex,
      dayKey,
      patientName,
      slotTime,
    });
    setOffReason('Fever / Sick');
    setCustomOffReason('');
  };

  const handleConfirmMarkOff = () => {
    if (!offModalState) return;
    const finalReason = customOffReason.trim() || offReason;
    if (onToggleSlotOffStatus) {
      onToggleSlotOffStatus(offModalState.slotIndex, offModalState.dayKey, true, finalReason);
    }
    setOffModalState(null);
  };

  const handleUndoMarkOff = (slotIndex: number, dayKey: DayKey) => {
    if (onToggleSlotOffStatus) {
      onToggleSlotOffStatus(slotIndex, dayKey, false);
    }
  };

  // Inline time editing state
  const [editingTimeState, setEditingTimeState] = useState<{
    slotIndex: number;
    dayKey: DayKey;
    timeValue: string;
  } | null>(null);

  // Inline cell patient editing state
  const [editingCellState, setEditingCellState] = useState<{
    slotIndex: number;
    dayKey: DayKey;
    patientValue: string;
  } | null>(null);

  const lastSlotTime = getLastSlotTiming(schedule);
  const next45mSlot = calculateNextSlotTime(lastSlotTime, 45);

  const handleQuickAdd45m = () => {
    if (!onAddSlot) return;
    const newSlot: ScheduleSlot = {
      id: generateUUID(),
      time: next45mSlot,
      isBreak: false,
      mon: '',
      tue: '',
      wed: '',
      thu: '',
      fri: '',
      sat: '',
    };
    onAddSlot(newSlot);
  };

  const handleQuickAddForDay = (day: DayKey) => {
    if (onAddSlotForDay) {
      onAddSlotForDay(day);
    } else if (onAddSlot) {
      const nextTime = calculateNextSlotTimeForDay(schedule, day, 45);
      const newSlot: ScheduleSlot = {
        id: generateUUID(),
        time: nextTime,
        isBreak: false,
        mon: '',
        tue: '',
        wed: '',
        thu: '',
        fri: '',
        sat: '',
        dayTimes: {
          [day]: nextTime,
        },
      };
      onAddSlot(newSlot);
    }
  };

  const handleSaveInlineTime = () => {
    if (!editingTimeState) return;
    const { slotIndex, dayKey, timeValue } = editingTimeState;
    if (onUpdateSlotDayTime) {
      onUpdateSlotDayTime(slotIndex, dayKey, timeValue.trim());
    } else {
      onUpdateSlotTime(slotIndex, timeValue.trim());
    }
    setEditingTimeState(null);
  };

  const handleSaveInlineCell = () => {
    if (!editingCellState) return;
    const { slotIndex, dayKey, patientValue } = editingCellState;
    onUpdateSlotCell(slotIndex, dayKey, patientValue.trim());
    setEditingCellState(null);
  };

  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  const todayDateFormatted = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const query = searchQuery.trim().toLowerCase();

  // Calculate counts per day
  const dayCounts = useMemo(() => {
    const counts: Record<DayKey, number> = {
      mon: 0,
      tue: 0,
      wed: 0,
      thu: 0,
      fri: 0,
      sat: 0,
    };
    (schedule?.slots || []).forEach((slot) => {
      if (!slot) return;
      if (!slot.isBreak) {
        DAYS_LIST.forEach((d) => {
          if ((slot[d.key] || '').trim()) {
            counts[d.key]++;
          }
        });
      }
    });
    return counts;
  }, [schedule?.slots]);

  const matchingCount = useMemo(() => {
    if (!query) return 0;
    let count = 0;
    (schedule?.slots || []).forEach((slot) => {
      if (!slot) return;
      DAYS_LIST.forEach((d) => {
        if ((slot[d.key] || '').toLowerCase().includes(query)) {
          count++;
        }
      });
    });
    return count;
  }, [schedule?.slots, query]);

  const handleSaveShift = () => {
    if (shiftInput.trim() && shiftInput !== schedule.shift) {
      onUpdateShift(shiftInput.trim());
      setIsEditingShift(false);
    } else {
      setIsEditingShift(false);
    }
  };

  // Theme-specific styles
  const controlBarBg = isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : isEmerald
    ? 'bg-[#08231d]/95 border-[#15463b] text-emerald-50 shadow-2xl backdrop-blur-md'
    : isSapphire
    ? 'bg-[#0a112c]/95 border-indigo-950/80 text-white shadow-2xl backdrop-blur-md'
    : isAmethyst
    ? 'bg-[#130b22]/95 border-purple-950/80 text-white shadow-2xl backdrop-blur-md'
    : isNordic
    ? 'bg-[#151f30]/95 border-slate-700/60 text-slate-100 shadow-xl backdrop-blur-md'
    : 'bg-slate-900/90 border-slate-800 text-white shadow-xl backdrop-blur-md';

  const searchInputBg = isLight
    ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white'
    : isEmerald
    ? 'bg-[#04130f] border-[#15463b] text-emerald-100 placeholder:text-emerald-600 focus:border-emerald-400'
    : isSapphire
    ? 'bg-[#060c22] border-indigo-900/70 text-indigo-100 placeholder:text-indigo-400/60 focus:border-cyan-400'
    : isAmethyst
    ? 'bg-[#0d071a] border-purple-900/70 text-purple-100 placeholder:text-purple-400/60 focus:border-pink-400'
    : isNordic
    ? 'bg-[#0e1726] border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-cyan-400'
    : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500 focus:border-cyan-500';

  const shiftBadgeBg = isLight
    ? 'bg-slate-100 border-slate-200 text-slate-800'
    : isEmerald
    ? 'bg-[#051713] border-[#15463b] text-emerald-200'
    : isSapphire
    ? 'bg-[#070e28] border-indigo-900/50 text-indigo-200'
    : isAmethyst
    ? 'bg-[#10081d] border-purple-900/50 text-purple-200'
    : isNordic
    ? 'bg-[#0f1a2a] border-slate-700/50 text-slate-200'
    : 'bg-slate-950 border-slate-800 text-slate-300';

  const tableContainerBg = isLight
    ? 'bg-white border-slate-200 shadow-xl'
    : isEmerald
    ? 'bg-[#071d18]/95 border-[#15463b]/70 shadow-2xl'
    : isSapphire
    ? 'bg-[#080f2b]/95 border-indigo-950/80 shadow-2xl'
    : isAmethyst
    ? 'bg-[#11091f]/95 border-purple-950/80 shadow-2xl'
    : isNordic
    ? 'bg-[#131d2d]/95 border-slate-700/70 shadow-2xl'
    : 'bg-slate-900/95 border-slate-800/70 shadow-2xl';

  const tableHeaderBg = isLight
    ? 'bg-slate-100/90 text-slate-800'
    : isEmerald
    ? 'bg-[#0b2d24] text-emerald-200'
    : isSapphire
    ? 'bg-[#0c163b] text-indigo-200'
    : isAmethyst
    ? 'bg-[#180d2c] text-purple-200'
    : isNordic
    ? 'bg-[#182438] text-slate-200'
    : 'bg-slate-900/90 text-slate-300';

  const colDividerClass =
    borderStyle === 'grid'
      ? isLight
        ? 'border-r border-slate-300'
        : 'border-r border-slate-700/60'
      : borderStyle === 'refined'
      ? isLight
        ? 'border-r border-slate-200/80'
        : 'border-r border-slate-800/40'
      : '';

  const filteredDays = useMemo(() => {
    if (selectedDayFilter === 'all') return DAYS_LIST;
    return DAYS_LIST.filter((d) => d.key === selectedDayFilter);
  }, [selectedDayFilter]);

  return (
    <div className="space-y-4">
      {/* Control Bar (Search, View Mode Switcher, Shift, Presets) */}
      <div className={`${controlBarBg} border p-4 rounded-3xl no-print shadow-lg`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search
              className={`absolute left-3.5 top-3 w-4 h-4 ${
                isEmerald
                  ? 'text-emerald-400'
                  : isSapphire
                  ? 'text-indigo-400'
                  : isAmethyst
                  ? 'text-purple-400'
                  : 'text-cyan-500'
              }`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient name (e.g. Yahya, Mustafa)..."
              className={`w-full ${searchInputBg} border rounded-xl pl-10 pr-24 py-2.5 text-xs focus:outline-none focus:ring-1 transition-all font-medium`}
            />
            {searchQuery && (
              <div className="absolute right-2.5 top-2 flex items-center gap-1.5">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                  isLight ? 'bg-sky-50 text-sky-700 border-sky-300' : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
                }`}>
                  {matchingCount} found
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className={`text-xs px-1 cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'}`}
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* Shift Details & Quick Actions */}
          <div className="flex flex-wrap items-center gap-3">
            {/* View Layout Switcher */}
            <div className={`flex items-center p-1 rounded-2xl border ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/25 border-slate-800/80'
            }`}>
              <button
                type="button"
                onClick={() => setViewLayout('boxes')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewLayout === 'boxes'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-white'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
                title="Individual Day Boxes: Day on top, Time below, Patient Name below inside each box"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Day Columns (Individual Boxes)</span>
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('matrix')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  viewLayout === 'matrix'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-white'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
                title="Full Matrix Grid View"
              >
                <Grid className="w-3.5 h-3.5" />
                <span>Matrix Table</span>
              </button>
            </div>

            {/* Shift Badge */}
            <div className={`flex items-center gap-2 ${shiftBadgeBg} border px-3.5 py-2 rounded-xl`}>
              <Clock className={`w-4 h-4 shrink-0 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
              {isEditingShift && isAdmin ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={shiftInput}
                    onChange={(e) => setShiftInput(e.target.value)}
                    className={`border rounded px-2 py-0.5 text-xs font-mono focus:outline-none ${
                      isLight
                        ? 'bg-white border-sky-400 text-slate-900'
                        : 'bg-black/40 border-cyan-500/50 text-white'
                    }`}
                    placeholder="e.g. 12:30 PM TO 6:00 PM"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveShift();
                      if (e.key === 'Escape') setIsEditingShift(false);
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleSaveShift}
                    className="p-1 text-emerald-500 hover:bg-emerald-500/20 rounded cursor-pointer"
                    title="Save shift"
                  >
                    ✓
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingShift(false)}
                    className={`p-1 rounded cursor-pointer ${isLight ? 'text-slate-500 hover:bg-slate-200' : 'text-slate-400 hover:bg-slate-700/50'}`}
                    title="Cancel"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div>
                    <span className={`text-[10px] uppercase tracking-wider block leading-tight font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Working Shift
                    </span>
                    <span className={`text-xs font-mono font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                      {schedule.shift}
                    </span>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setShiftInput(schedule.shift);
                        setIsEditingShift(true);
                      }}
                      className={`p-1 rounded transition-colors cursor-pointer ${isLight ? 'text-slate-500 hover:text-sky-700' : 'text-slate-400 hover:text-cyan-400'}`}
                      title="Edit shift timings"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Admin Actions */}
            <button
              type="button"
              onClick={() => openShareModalFor()}
              title="Share updated schedule & Parent Portal credentials via WhatsApp"
              className={`font-bold text-xs px-3 py-2 rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer ${
                isLight
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border-emerald-500/40'
              }`}
            >
              <MessageCircle className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
              <span>Share WhatsApp</span>
            </button>

            {isAdmin && (
              <div className="flex items-center gap-2">
                {/* 1-Click +45m Auto Slot Button */}
                <button
                  type="button"
                  onClick={handleQuickAdd45m}
                  title={`Auto Gap: Add next 45-minute slot (${next45mSlot})`}
                  className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-md active:scale-[0.98] transition-all cursor-pointer border border-emerald-400/40"
                >
                  <Zap className="w-3.5 h-3.5 text-yellow-300" />
                  <span>+ Auto Slot ({next45mSlot.split(' - ')[0]})</span>
                </button>

                {/* Custom Slot Modal */}
                <button
                  type="button"
                  onClick={onOpenAddSlotModal}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-md active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Custom Slot</span>
                </button>

                {/* Edit Profile */}
                {onOpenEditProfile && (
                  <button
                    type="button"
                    onClick={onOpenEditProfile}
                    className={`border font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer ${
                      isLight
                        ? 'border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800'
                        : 'border-indigo-500/40 bg-indigo-950/40 hover:bg-indigo-900/60 text-indigo-300'
                    }`}
                    title="Edit therapist profile, shift and branch"
                  >
                    <UserCog className={`w-3.5 h-3.5 ${isLight ? 'text-indigo-600' : 'text-cyan-400'}`} />
                    <span>Edit Profile</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Day Filter Pills & Border Style Selector */}
        <div className={`flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/60'}`}>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
            <span className={`text-[10px] font-bold uppercase tracking-wider mr-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Filter Day:
            </span>
            <button
              type="button"
              onClick={() => setSelectedDayFilter('all')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedDayFilter === 'all'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              All Days (Mon - Sat)
            </button>
            {DAYS_LIST.map((day) => (
              <button
                key={day.key}
                type="button"
                onClick={() => setSelectedDayFilter(day.key)}
                className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  selectedDayFilter === day.key
                    ? 'bg-cyan-600 text-white shadow-sm font-bold'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                <span>{day.shortLabel}</span>
                <span className="text-[10px] opacity-75 font-mono tabular-nums">({dayCounts[day.key] || 0})</span>
              </button>
            ))}
          </div>

          {/* Border Style Selector */}
          <div className={`flex items-center gap-1 shrink-0 p-1 rounded-xl border ${
            isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/20 border-slate-800/60'
          }`}>
            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              <Layers className={`w-3 h-3 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} /> Border:
            </span>
            <button
              type="button"
              onClick={() => setBorderStyle('refined')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                borderStyle === 'refined'
                  ? 'bg-cyan-600 text-white font-bold'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Refined Subtle
            </button>
            <button
              type="button"
              onClick={() => setBorderStyle('grid')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                borderStyle === 'grid'
                  ? 'bg-cyan-600 text-white font-bold'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Crisp Grid
            </button>
            <button
              type="button"
              onClick={() => setBorderStyle('minimal')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                borderStyle === 'minimal'
                  ? 'bg-cyan-600 text-white font-bold'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Seamless
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. PRIMARY REQUESTED VIEW: DAY COLUMNS (Day on Top -> Time Below -> Patient Name Below) */}
      {/* ========================================================================= */}
      {viewLayout === 'boxes' ? (
        <div id="printableArea" className={`print-area ${hideEmptyCells ? 'print-hide-empty' : ''}`}>
          {/* Day Columns Container */}
          <div
            className={`grid grid-cols-1 ${
              selectedDayFilter === 'all'
                ? 'md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'
                : 'grid-cols-1 max-w-xl mx-auto'
            } gap-4`}
          >
            {filteredDays.map((day) => {
              const daySlots = schedule?.slots || [];
              const bookedCount = dayCounts[day.key] || 0;

              return (
                <div
                  key={day.key}
                  className={`flex flex-col rounded-3xl border overflow-hidden ${
                    isLight
                      ? 'bg-white border-slate-200 shadow-md'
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
                  {/* Day Column Header */}
                  <div
                    className={`p-3.5 border-b flex items-center justify-between ${
                      isLight
                        ? 'bg-slate-100 border-slate-200 text-slate-900'
                        : isEmerald
                        ? 'bg-[#0b2d24] border-[#15463b] text-emerald-200'
                        : isSapphire
                        ? 'bg-[#0c163b] border-indigo-950 text-indigo-200'
                        : isAmethyst
                        ? 'bg-[#180d2c] border-purple-950 text-purple-200'
                        : isNordic
                        ? 'bg-[#182438] border-slate-700 text-slate-200'
                        : 'bg-slate-950 border-slate-800 text-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm uppercase tracking-wider">
                          {day.label}
                        </span>
                        <span className={`text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full font-bold border ${
                          isLight
                            ? 'bg-sky-100 text-sky-800 border-sky-300'
                            : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                        }`}>
                          {bookedCount} Booked
                        </span>
                      </div>
                      <span className={`text-[10px] block mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {daySlots.length} Total Slot Windows
                      </span>
                    </div>

                    {/* Quick + Add Slot for this specific day */}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleQuickAddForDay(day.key)}
                        className={`p-1.5 rounded-xl border transition-all cursor-pointer shadow-xs ${
                          isLight
                            ? 'bg-sky-100 hover:bg-sky-200 text-sky-700 border-sky-300'
                            : 'bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-400 border-cyan-500/30'
                        }`}
                        title={`Add next 45m slot to ${day.label}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Vertically Stacked Individual Slot Boxes */}
                  <div className="p-3 space-y-3 flex-1 overflow-y-auto max-h-[850px]">
                    {daySlots.length === 0 ? (
                      <div className={`p-6 text-center text-xs text-slate-500 border border-dashed rounded-2xl ${isLight ? 'border-slate-300' : 'border-slate-800'}`}>
                        No slots configured.
                      </div>
                    ) : (
                      daySlots.map((slot, slotIndex) => {
                        const slotTime = getSlotTimeForDay(slot, day.key);
                        const patientName = slot[day.key] || '';
                        const isBreak = slot.isBreak || patientName.toUpperCase().includes('BREAK');
                        const isBooked = !!patientName.trim() && !isBreak;
                        const isVacant = !patientName.trim() && !isBreak;

                        if (hideEmptyCells && isVacant) {
                          return null;
                        }

                        const isSearchMatch =
                          query && patientName.toLowerCase().includes(query);

                        const isEditingThisTime =
                          editingTimeState?.slotIndex === slotIndex &&
                          editingTimeState?.dayKey === day.key;

                        const isEditingThisCell =
                          editingCellState?.slotIndex === slotIndex &&
                          editingCellState?.dayKey === day.key;

                        return (
                          <div
                            key={slot.id || `slot-${slotIndex}`}
                            className={`rounded-2xl p-3 border transition-all duration-200 relative group ${
                              isBreak
                                ? isLight
                                  ? 'bg-amber-50/90 border-amber-200 text-amber-900'
                                  : 'bg-amber-950/20 border-amber-900/40 text-amber-200'
                                : isSearchMatch
                                ? 'bg-sky-500/10 border-sky-400 shadow-md ring-1 ring-sky-400'
                                : isBooked
                                ? isLight
                                  ? 'bg-white border-slate-200 hover:border-sky-400 hover:shadow-md'
                                  : isEmerald
                                  ? 'bg-[#061a15]/80 border-[#15463b] hover:border-emerald-500/70 hover:shadow-lg'
                                  : isSapphire
                                  ? 'bg-[#070e28]/80 border-indigo-950/80 hover:border-indigo-500/70 hover:shadow-lg'
                                  : isAmethyst
                                  ? 'bg-[#10081f]/80 border-purple-950/80 hover:border-purple-500/70 hover:shadow-lg'
                                  : 'bg-slate-950/70 border-slate-800 hover:border-cyan-500/60 hover:shadow-lg'
                                : isLight
                                ? 'bg-slate-50/60 border-dashed border-slate-300 opacity-80 hover:opacity-100 hover:border-slate-400'
                                : 'bg-slate-950/30 border-dashed border-slate-800/80 opacity-70 hover:opacity-100'
                            }`}
                          >
                            {/* 1. UPPER PART: DAY BADGE + TIME BADGE */}
                            <div className={`flex items-center justify-between gap-2 pb-2 mb-2 border-b ${
                              isLight ? 'border-slate-200' : 'border-slate-800/50'
                            }`}>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {/* Day Tag */}
                                <span className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded font-mono ${
                                  isLight ? 'bg-slate-200 text-slate-800' : 'bg-slate-800 text-slate-300'
                                }`}>
                                  {day.shortLabel}
                                </span>

                                {/* TIME BADGE (Requested: e.g. 09:45 AM TO 10:30 AM) */}
                                {isEditingThisTime ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      value={editingTimeState.timeValue}
                                      onChange={(e) =>
                                        setEditingTimeState({
                                          ...editingTimeState,
                                          timeValue: e.target.value,
                                        })
                                      }
                                      className={`rounded px-1.5 py-0.5 text-xs font-mono w-36 focus:outline-none border ${
                                        isLight
                                          ? 'bg-white border-sky-500 text-slate-900 focus:ring-1 focus:ring-sky-400'
                                          : 'bg-black/60 border-cyan-400 text-white'
                                      }`}
                                      autoFocus
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleSaveInlineTime();
                                        if (e.key === 'Escape') setEditingTimeState(null);
                                      }}
                                    />
                                    <button
                                      type="button"
                                      onClick={handleSaveInlineTime}
                                      className="p-1 text-emerald-400 hover:bg-emerald-500/20 rounded"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingTimeState(null)}
                                      className="p-1 text-slate-400 hover:bg-slate-800 rounded"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <span
                                      onClick={() => {
                                        if (isAdmin) {
                                          setEditingTimeState({
                                            slotIndex,
                                            dayKey: day.key,
                                            timeValue: slotTime,
                                          });
                                        }
                                      }}
                                      title={isAdmin ? 'Click to edit timing for this slot' : ''}
                                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 border transition-all ${
                                        isAdmin ? 'cursor-pointer hover:border-cyan-400' : ''
                                      } ${
                                        isLight
                                          ? 'bg-sky-50 text-sky-800 border-sky-200'
                                          : isEmerald
                                          ? 'bg-[#061814] text-emerald-300 border-[#15463b]'
                                          : isSapphire
                                          ? 'bg-[#0a122e] text-cyan-300 border-indigo-900/60'
                                          : isAmethyst
                                          ? 'bg-[#150a24] text-pink-300 border-purple-900/60'
                                          : 'bg-cyan-950/40 text-cyan-300 border-cyan-800/40'
                                      }`}
                                    >
                                      <Clock3 className={`w-3 h-3 shrink-0 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
                                      <span>{slotTime}</span>
                                    </span>
                                    {isAdmin && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingTimeState({
                                            slotIndex,
                                            dayKey: day.key,
                                            timeValue: slotTime,
                                          })
                                        }
                                        className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
                                        title="Edit this timing"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                                {slot.syncStatus === 'pending' && (
                                  <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                    title="Saved locally offline — queued for automatic cloud sync"
                                  >
                                    <CloudOff className="w-2.5 h-2.5" />
                                    <span>Pending Sync</span>
                                  </span>
                                )}
                              </div>

                                {/* Action Icons (Break / Delete) */}
                              {isAdmin && (
                                <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={() => onToggleBreak(slotIndex)}
                                    title={isBreak ? 'Unmark Break' : 'Set as Break'}
                                    className={`p-1 rounded-md transition-colors cursor-pointer ${
                                      isBreak
                                        ? isLight
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-amber-500/20 text-amber-300'
                                        : isLight
                                        ? 'text-slate-500 hover:text-amber-700 hover:bg-amber-100'
                                        : 'text-slate-500 hover:text-amber-400 hover:bg-slate-800'
                                    }`}
                                  >
                                    <Coffee className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteSlot(slotIndex)}
                                    title="Delete Slot"
                                    className={`p-1 rounded-md transition-colors cursor-pointer ${
                                      isLight
                                        ? 'text-slate-500 hover:text-rose-700 hover:bg-rose-100'
                                        : 'text-slate-500 hover:text-rose-400 hover:bg-slate-800'
                                    }`}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* 2. LOWER PART: PATIENT NAME (Requested: isi k neechy paitent ka naam ajaye) */}
                            <div className="space-y-1.5">
                              {isEditingThisCell ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={editingCellState.patientValue}
                                    onChange={(e) =>
                                      setEditingCellState({
                                        ...editingCellState,
                                        patientValue: e.target.value,
                                      })
                                    }
                                    placeholder="Enter Patient Name..."
                                    className={`w-full rounded-lg px-2 py-1 text-xs font-bold focus:outline-none border ${
                                      isLight
                                        ? 'bg-white border-sky-500 text-slate-900 shadow-sm'
                                        : 'bg-black/70 border-cyan-400 text-white'
                                    }`}
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleSaveInlineCell();
                                      if (e.key === 'Escape') setEditingCellState(null);
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={handleSaveInlineCell}
                                    className="p-1 text-emerald-400 hover:bg-emerald-500/20 rounded"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCellState(null)}
                                    className="p-1 text-slate-400 hover:bg-slate-800 rounded"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div
                                  onClick={() => {
                                    if (isAdmin) {
                                      setEditingCellState({
                                        slotIndex,
                                        dayKey: day.key,
                                        patientValue: patientName,
                                      });
                                    }
                                  }}
                                  className={`rounded-xl p-2 transition-all ${
                                    isAdmin ? (isLight ? 'cursor-pointer hover:bg-slate-100' : 'cursor-pointer hover:bg-white/5') : ''
                                  }`}
                                >
                                  {isBreak ? (
                                    <div className={`flex items-center gap-1.5 font-extrabold text-xs ${
                                      isLight ? 'text-amber-800' : 'text-amber-300'
                                    }`}>
                                      <Coffee className="w-3.5 h-3.5" />
                                      <span>{patientName || 'TEA / CLINICAL BREAK'}</span>
                                    </div>
                                  ) : isBooked ? (
                                    <div>
                                      <div className="flex items-center justify-between">
                                        <span className={`font-black text-sm tracking-tight block ${
                                          slot.slotOffStatus?.[day.key]?.isOff
                                            ? isLight ? 'line-through text-rose-700' : 'line-through text-rose-300'
                                            : isLight
                                            ? 'text-slate-900'
                                            : 'text-white'
                                        }`}>
                                          {patientName}
                                        </span>
                                        {isAdmin && (
                                          <Edit3 className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                                        )}
                                      </div>
                                      <div className="flex items-center justify-between gap-1.5 mt-1">
                                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                                          isLight
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                        }`}>
                                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                          Booked Session
                                        </span>
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openShareModalFor(patientName);
                                            }}
                                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border flex items-center gap-1 cursor-pointer transition-colors ${
                                              isLight
                                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                                                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border-emerald-500/30'
                                            }`}
                                            title="Send schedule & GRN credentials via WhatsApp"
                                          >
                                            <MessageCircle className="w-3 h-3" />
                                          </button>
                                          {isAdmin && !slot.slotOffStatus?.[day.key]?.isOff && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleOpenMarkOff(slotIndex, day.key, patientName, slotTime);
                                              }}
                                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 cursor-pointer transition-colors ${
                                                isLight
                                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                                                  : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30'
                                              }`}
                                              title="Mark child Off / Absent today for this slot"
                                            >
                                              <UserX className={`w-3 h-3 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                                              <span>Mark Off</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      {/* Slot Off Status Alert */}
                                      {slot.slotOffStatus?.[day.key]?.isOff && (
                                        <div className={`mt-1.5 p-2 rounded-xl border text-xs font-bold space-y-1 ${
                                          isLight
                                            ? 'bg-rose-50 border-rose-300 text-rose-800'
                                            : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                                        }`}>
                                          <div className="flex items-center justify-between gap-1">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                              <UserX className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                                              <span className="truncate">OFF / ABSENT Today</span>
                                            </div>
                                            {isAdmin && (
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleUndoMarkOff(slotIndex, day.key);
                                                }}
                                                className="px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer transition-colors shadow-xs"
                                                title="Cancel Off and mark present"
                                              >
                                                Undo
                                              </button>
                                            )}
                                          </div>
                                          <div className={`text-[10px] font-normal ${isLight ? 'text-rose-700' : 'text-slate-300'}`}>
                                            Reason: <strong className={isLight ? 'text-rose-900' : 'text-rose-200'}>{slot.slotOffStatus?.[day.key]?.reason || 'Absent'}</strong>
                                            {slot.slotOffStatus?.[day.key]?.markedBy ? ` • By ${slot.slotOffStatus?.[day.key]?.markedBy}` : ''}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div className={`flex items-center justify-between transition-colors py-1 ${
                                      isLight ? 'text-slate-500 hover:text-sky-600' : 'text-slate-500 hover:text-cyan-400'
                                    }`}>
                                      <span className="text-xs font-medium italic">
                                        {isAdmin ? '+ Click to assign patient' : 'Vacant Slot'}
                                      </span>
                                      {isAdmin && <Plus className="w-3.5 h-3.5 opacity-60" />}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* 2. MATRIX GRID VIEW */
        /* ========================================================================= */
        <div id="printableArea" className={`print-area ${hideEmptyCells ? 'print-hide-empty' : ''}`}>
          <div
            className={`${tableContainerBg} border rounded-3xl overflow-hidden print:border-none print:shadow-none print:bg-white transition-all`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className={`border-b ${tableHeaderBg} ${isLight ? 'border-slate-200' : 'border-slate-800'} print:bg-slate-100 print:text-black`}>
                    <th className="p-3.5 w-16 text-center text-xs font-bold uppercase tracking-wider">
                      #
                    </th>
                    {filteredDays.map((day) => (
                      <th
                        key={day.key}
                        className={`p-3.5 min-w-[160px] ${tableHeaderBg} ${colDividerClass} text-xs font-bold uppercase tracking-wider`}
                      >
                        <div className="flex items-center justify-between">
                          <span>{day.label}</span>
                          <span className={`text-[10px] font-mono tabular-nums ${isLight ? 'text-sky-700' : 'text-cyan-400'}`}>
                            ({dayCounts[day.key] || 0})
                          </span>
                        </div>
                      </th>
                    ))}
                    {isAdmin && (
                      <th className="p-2 w-20 text-center text-xs font-bold uppercase tracking-wider no-print">
                        Action
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody className={`text-sm divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/40'}`}>
                  {(schedule?.slots || []).map((slot, slotIndex) => (
                    <tr
                      key={slot.id || `slot-row-${slotIndex}`}
                      className={`transition-colors ${isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/20'}`}
                    >
                      <td className={`p-3 text-center text-xs font-mono tabular-nums font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {slotIndex + 1}
                      </td>

                      {filteredDays.map((day) => (
                        <MatrixGridCell
                          key={day.key}
                          slot={slot}
                          slotIndex={slotIndex}
                          dayKey={day.key}
                          isAdmin={isAdmin}
                          onUpdateSlotCell={onUpdateSlotCell}
                          onUpdateSlotDayTime={onUpdateSlotDayTime}
                          onOpenMarkOffModal={handleOpenMarkOff}
                          onUndoMarkOff={handleUndoMarkOff}
                          colDividerClass={colDividerClass}
                          theme={theme}
                        />
                      ))}

                      {isAdmin && (
                        <td className="p-2 text-center no-print">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleBreak(slotIndex)}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isLight
                                  ? 'text-slate-500 hover:text-amber-700 hover:bg-amber-100'
                                  : 'text-slate-400 hover:text-amber-400 hover:bg-slate-800'
                              }`}
                              title="Toggle Break"
                            >
                              <Coffee className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSlot(slotIndex)}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isLight
                                  ? 'text-slate-500 hover:text-rose-700 hover:bg-rose-100'
                                  : 'text-slate-400 hover:text-rose-400 hover:bg-slate-800'
                              }`}
                              title="Delete Slot"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Mark Child Off / Absent Confirmation Modal */}
      {offModalState?.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200 no-print">
          <div className={`w-full max-w-md rounded-3xl border shadow-2xl p-6 space-y-4 ${
            isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-700/80 text-white'
          }`}>
            <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
              <div className="flex items-center gap-2.5">
                <div className={`p-2.5 rounded-2xl border ${
                  isLight ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                }`}>
                  <UserX className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">Mark Client Off / Absent</h3>
                  <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Mark slot as absent without removing student</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOffModalState(null)}
                className={`p-1.5 rounded-xl cursor-pointer ${
                  isLight ? 'hover:bg-slate-100 text-slate-500 hover:text-slate-900' : 'hover:bg-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`p-3.5 rounded-2xl border space-y-2 text-xs ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800/80'
            }`}>
              <div className="flex justify-between items-center">
                <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Child / Student:</span>
                <span className={`font-black text-sm ${isLight ? 'text-sky-700' : 'text-cyan-300'}`}>{offModalState.patientName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Scheduled Time Slot:</span>
                <span className={`font-mono font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                  {offModalState.dayKey.toUpperCase()} • {offModalState.slotTime}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Therapist:</span>
                <span className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{schedule.title}</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className={`block text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Select Absence Reason:
              </label>
              <div className="grid grid-cols-2 gap-2">
                {['Fever / Sick', 'Family Emergency', 'Out of Station', 'Transport Delay', 'Doctor Visit', 'General Leave'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setOffReason(preset);
                      setCustomOffReason('');
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all text-left cursor-pointer ${
                      offReason === preset && !customOffReason
                        ? isLight
                          ? 'bg-rose-50 text-rose-800 border-rose-400 shadow-sm'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-sm'
                        : isLight
                        ? 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                        : 'bg-slate-800/60 text-slate-400 border-slate-700/60 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="pt-1.5">
                <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Or custom note:
                </label>
                <input
                  type="text"
                  value={customOffReason}
                  onChange={(e) => setCustomOffReason(e.target.value)}
                  placeholder="e.g. Mother notified child has fever..."
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-sky-500'
                      : 'bg-slate-950 border-slate-700 text-white focus:border-cyan-400'
                  }`}
                />
              </div>
            </div>

            <div className={`p-3 rounded-2xl border text-[11px] flex items-start gap-2 ${
              isLight
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-amber-500/10 border-amber-500/20 text-amber-300'
            }`}>
              <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
              <span>
                Therapist apne portal se dekh lengi k bacha nahi aa raha (OFF). Slot ka scheduled timing aur enrollment retain rahega.
              </span>
            </div>

            <div className={`flex justify-end gap-2.5 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
              <button
                type="button"
                onClick={() => setOffModalState(null)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMarkOff}
                className="px-5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white shadow-lg flex items-center gap-1.5 cursor-pointer"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Confirm Mark Off</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Schedule via WhatsApp Modal */}
      {isShareModalOpen && (() => {
        const activeStudent = shareModalStudent || enrolledStudentsList[0] || '';
        const matchedGrn = findExistingGrnForClient(activeStudent, undefined, receipts, clientProfiles, users) || '';
        const parentUser = matchedGrn
          ? (Object.values(users) as UserAccount[]).find(
              (u) => u.role === 'parent' && normalizeGrn(u.grn || u.username) === matchedGrn
            ) || null
          : null;
        const sessions = buildClientLiveSchedule({
          grn: matchedGrn,
          studentName: activeStudent,
          schedules: { [schedule.key]: schedule },
          receipts,
          clientProfile: matchedGrn ? clientProfiles[matchedGrn] : undefined,
        });
        const branchLabel =
          normalizeBranchId(schedule.branch) === 'pechs'
            ? 'PECHS Branch Campus'
            : 'Johar Branch (Main Branch)';
        const previewMsg = buildScheduleShareWhatsAppMessage({
          grn: matchedGrn,
          studentName: activeStudent || 'Student',
          branchName: branchLabel,
          sessions,
          parentUser,
        });
        const waHref = buildWhatsAppUrl(sharePhoneOverride, previewMsg);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm no-print">
            <div className={`w-full max-w-lg rounded-3xl border shadow-2xl p-6 space-y-4 ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-700/80 text-white'
            }`}>
              <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <div className="flex items-center gap-2.5">
                  <div className={`p-2.5 rounded-2xl border ${
                    isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  }`}>
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black">Share Therapy Schedule via WhatsApp</h3>
                    <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Auto-formats timings, OFF notices & Parent Portal GRN credentials
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(false)}
                  className={`p-1.5 rounded-xl cursor-pointer ${
                    isLight ? 'hover:bg-slate-100 text-slate-500 hover:text-slate-900' : 'hover:bg-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className={`font-bold block mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>Select Child / Student</label>
                  <select
                    value={activeStudent}
                    onChange={(e) => openShareModalFor(e.target.value)}
                    className={`w-full border rounded-xl px-3 py-2 text-xs font-bold focus:outline-none ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-sky-500' : 'bg-slate-950 border-slate-700 text-white focus:border-cyan-500'
                    }`}
                  >
                    {enrolledStudentsList.length === 0 ? (
                      <option value="">No booked students in this roster</option>
                    ) : (
                      enrolledStudentsList.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className={`font-bold block mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>Parent WhatsApp Phone</label>
                  <input
                    type="text"
                    value={sharePhoneOverride}
                    onChange={(e) => setSharePhoneOverride(e.target.value)}
                    placeholder="e.g. 0333-3510743"
                    className={`w-full border rounded-xl px-3 py-2 text-xs font-mono focus:outline-none ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500' : 'bg-slate-950 border-slate-700 text-white focus:border-emerald-500'
                    }`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono font-bold ${
                  isLight ? 'bg-sky-50 text-sky-800 border-sky-300' : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                }`}>
                  <KeyRound className="w-3 h-3" />
                  {matchedGrn ? `GRN: ${matchedGrn}` : 'GRN not yet linked to receipt'}
                </span>
                {parentUser && (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono ${
                    isLight ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  }`}>
                    Password: {parentUser.pass}
                  </span>
                )}
              </div>

              <div className={`border rounded-2xl p-3 max-h-52 overflow-y-auto ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}>
                <pre className={`text-[11px] font-mono whitespace-pre-wrap leading-relaxed ${
                  isLight ? 'text-slate-800' : 'text-slate-300'
                }`}>
                  {previewMsg}
                </pre>
              </div>

              <div className={`flex flex-wrap items-center justify-end gap-2 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(previewMsg);
                    if (onShowToast) {
                      onShowToast(
                        ok ? 'Copied Schedule & Credentials to clipboard!' : 'Could not copy automatically',
                        ok ? 'success' : 'error'
                      );
                    }
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                >
                  <Copy className={`w-3.5 h-3.5 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
                  <span>Copy Credentials & Schedule</span>
                </button>

                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Send via WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
