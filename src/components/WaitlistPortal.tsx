import React, { useState, useMemo } from 'react';
import {
  Clock,
  UserPlus,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Calendar,
  User,
  Phone,
  FileText,
  Trash2,
  Edit2,
  ArrowRight,
  GripVertical,
  Check,
  X,
  Sparkles,
  Download,
  Building2,
  Stethoscope,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  ExternalLink,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  WaitlistEntry,
  WaitlistCategory,
  WaitlistPriority,
  WaitlistStatus,
  ScheduleMap,
  TherapistSchedule,
  DayKey,
  DAYS_LIST,
  PortalTheme,
  UserAccount,
  AuditLogEntry,
  ScheduleSlot,
} from '../types';
import { generateUUID } from '../utils/offlineStorage';

export interface WaitlistPortalProps {
  currentUser: UserAccount;
  theme: PortalTheme;
  waitlist: WaitlistEntry[];
  schedules: ScheduleMap;
  onUpdateWaitlist: (
    nextWaitlist: WaitlistEntry[],
    auditEntry?: AuditLogEntry,
    toastMsg?: string
  ) => void;
  onUpdateSchedules: (
    nextSchedules: ScheduleMap,
    auditEntry?: AuditLogEntry,
    toastMsg?: string
  ) => void;
  onShowToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  onNavigateToSchedule?: (therapistKey: string) => void;
}

const CATEGORIES: WaitlistCategory[] = [
  'Speech Therapy',
  'Occupational Therapy',
  'Sensory Integration',
  'Behavioral Therapy',
  'Physiotherapy',
  'Psychology',
  'General Consultation',
];

const PRIORITIES: WaitlistPriority[] = ['Urgent', 'Standard', 'Flexible'];

export const WaitlistPortal: React.FC<WaitlistPortalProps> = ({
  currentUser,
  theme,
  waitlist = [],
  schedules = {},
  onUpdateWaitlist,
  onUpdateSchedules,
  onShowToast,
  onNavigateToSchedule,
}) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.category === 'admin';

  // State: Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WaitlistStatus>('waiting');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  // Interactive Allocation Grid: Selected Therapist
  const therapistList = useMemo(() => {
    return (Object.values(schedules || {}) as TherapistSchedule[]).sort((a, b) =>
      a.title.localeCompare(b.title)
    );
  }, [schedules]);

  const [selectedTherapistKey, setSelectedTherapistKey] = useState<string>(() => {
    return therapistList[0]?.key || 'MS SHAWANA';
  });

  const activeTherapist = schedules[selectedTherapistKey] || therapistList[0];

  // Drag and drop state
  const [draggedEntry, setDraggedEntry] = useState<WaitlistEntry | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null); // e.g. "slotId_dayKey"

  // Modal: Register or Edit Patient
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<WaitlistEntry | null>(null);

  // Form State
  const [formData, setFormData] = useState<{
    patientName: string;
    age: string;
    contactNumber: string;
    guardianName: string;
    category: WaitlistCategory;
    priority: WaitlistPriority;
    preferredTherapistKey: string;
    preferredDays: DayKey[];
    preferredTime: string;
    notes: string;
  }>({
    patientName: '',
    age: '',
    contactNumber: '',
    guardianName: '',
    category: 'Speech Therapy',
    priority: 'Standard',
    preferredTherapistKey: 'any',
    preferredDays: ['mon', 'wed', 'fri'],
    preferredTime: 'Morning (10:00 AM - 01:00 PM)',
    notes: '',
  });

  // Modal: Manual Quick Assignment Dialog
  const [assigningEntry, setAssigningEntry] = useState<WaitlistEntry | null>(null);
  const [assignTargetTherapist, setAssignTargetTherapist] = useState<string>('MS SHAWANA');
  const [assignTargetDay, setAssignTargetDay] = useState<DayKey>('mon');
  const [assignTargetSlotId, setAssignTargetSlotId] = useState<string>('');

  // Delete Confirmation Modal
  const [deletingEntry, setDeletingEntry] = useState<WaitlistEntry | null>(null);

  // Filtered Waitlist List
  const filteredWaitlist = useMemo(() => {
    return waitlist.filter((entry) => {
      // Status
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;

      // Category
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;

      // Priority
      if (priorityFilter !== 'all' && entry.priority !== priorityFilter) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = entry.patientName?.toLowerCase().includes(q);
        const matchesPhone = entry.contactNumber?.toLowerCase().includes(q);
        const matchesGuardian = entry.guardianName?.toLowerCase().includes(q);
        const matchesNotes = entry.notes?.toLowerCase().includes(q);
        const matchesCategory = entry.category?.toLowerCase().includes(q);
        if (!matchesName && !matchesPhone && !matchesGuardian && !matchesNotes && !matchesCategory) {
          return false;
        }
      }

      return true;
    });
  }, [waitlist, statusFilter, categoryFilter, priorityFilter, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const total = waitlist.length;
    const waiting = waitlist.filter((w) => w.status === 'waiting').length;
    const urgent = waitlist.filter((w) => w.status === 'waiting' && w.priority === 'Urgent').length;
    const scheduled = waitlist.filter((w) => w.status === 'scheduled').length;
    const cancelled = waitlist.filter((w) => w.status === 'cancelled').length;
    return { total, waiting, urgent, scheduled, cancelled };
  }, [waitlist]);

  // Handlers for Registration & Editing
  const handleOpenAddForm = () => {
    setEditingEntry(null);
    setFormData({
      patientName: '',
      age: '',
      contactNumber: '',
      guardianName: '',
      category: 'Speech Therapy',
      priority: 'Standard',
      preferredTherapistKey: 'any',
      preferredDays: ['mon', 'wed', 'fri'],
      preferredTime: '10:00 AM - 12:00 PM',
      notes: '',
    });
    setIsFormOpen(true);
  };

  const handleOpenEditForm = (entry: WaitlistEntry) => {
    setEditingEntry(entry);
    setFormData({
      patientName: entry.patientName,
      age: entry.age || '',
      contactNumber: entry.contactNumber || '',
      guardianName: entry.guardianName || '',
      category: entry.category,
      priority: entry.priority,
      preferredTherapistKey: entry.preferredTherapistKey || 'any',
      preferredDays: entry.preferredDays || ['mon'],
      preferredTime: entry.preferredTime || '',
      notes: entry.notes || '',
    });
    setIsFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.patientName.trim()) {
      onShowToast('Please enter patient name', 'warning');
      return;
    }

    const therapistObj = formData.preferredTherapistKey !== 'any'
      ? schedules[formData.preferredTherapistKey]
      : null;
    const preferredTherapistName = therapistObj
      ? `${therapistObj.title} (${therapistObj.department || 'Therapist'})`
      : 'Any Qualified Therapist';

    if (editingEntry) {
      // Edit existing
      const updated: WaitlistEntry = {
        ...editingEntry,
        ...formData,
        preferredTherapistName,
      };

      const nextWaitlist = waitlist.map((w) => (w.id === editingEntry.id ? updated : w));
      const auditEntry: AuditLogEntry = {
        id: generateUUID(),
        timestamp: new Date().toISOString(),
        formattedTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        userName: currentUser.name,
        userRole: currentUser.role,
        actionType: 'WAITLIST_UPDATE',
        title: `Updated Waitlist Record: ${updated.patientName}`,
        details: `Updated details for ${updated.patientName} (${updated.category}, ${updated.priority})`,
      };

      onUpdateWaitlist(nextWaitlist, auditEntry, `Updated waitlist record for ${updated.patientName}`);
    } else {
      // Add new
      const newEntry: WaitlistEntry = {
        id: generateUUID(),
        ...formData,
        preferredTherapistName,
        registeredAt: new Date().toISOString(),
        registeredBy: currentUser.username,
        registeredByName: currentUser.name,
        status: 'waiting',
      };

      const nextWaitlist = [newEntry, ...waitlist];
      const auditEntry: AuditLogEntry = {
        id: generateUUID(),
        timestamp: new Date().toISOString(),
        formattedTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        userName: currentUser.name,
        userRole: currentUser.role,
        actionType: 'WAITLIST_ADD',
        title: `Registered Waitlist Patient: ${newEntry.patientName}`,
        details: `Registered ${newEntry.patientName} into ${newEntry.category} queue (${newEntry.priority} priority)`,
      };

      onUpdateWaitlist(nextWaitlist, auditEntry, `Patient ${newEntry.patientName} added to waitlist!`);
    }

    setIsFormOpen(false);
  };

  const handleDeleteWaitlistEntry = (entry: WaitlistEntry) => {
    const nextWaitlist = waitlist.filter((w) => w.id !== entry.id);
    const auditEntry: AuditLogEntry = {
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      formattedTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      userName: currentUser.name,
      userRole: currentUser.role,
      actionType: 'WAITLIST_REMOVE',
      title: `Removed Waitlist Patient: ${entry.patientName}`,
      details: `Removed ${entry.patientName} from waitlist records`,
    };

    onUpdateWaitlist(nextWaitlist, auditEntry, `Removed ${entry.patientName} from waitlist`);
    setDeletingEntry(null);
  };

  const handleRevertToWaiting = (entry: WaitlistEntry) => {
    const updated: WaitlistEntry = {
      ...entry,
      status: 'waiting',
      assignedSlotInfo: undefined,
    };
    const nextWaitlist = waitlist.map((w) => (w.id === entry.id ? updated : w));
    onUpdateWaitlist(nextWaitlist, undefined, `${entry.patientName} status set back to Waiting`);
  };

  // Drag and Drop Logic
  const handleDragStart = (e: React.DragEvent, entry: WaitlistEntry) => {
    setDraggedEntry(entry);
    e.dataTransfer.setData('application/therapy-waitlist', JSON.stringify(entry));
    e.dataTransfer.setData('text/plain', entry.patientName);
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDragEnd = () => {
    setDraggedEntry(null);
    setDragOverTarget(null);
  };

  const handleDragOverSlot = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (dragOverTarget !== targetId) {
      setDragOverTarget(targetId);
    }
  };

  const handleDragLeaveSlot = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (dragOverTarget === targetId) {
      setDragOverTarget(null);
    }
  };

  /**
   * Execute assignment of a waitlisted patient into a specific therapist's slot on a specific day
   */
  const executeAssignment = (
    entry: WaitlistEntry,
    targetTherapistKey: string,
    slotId: string,
    dayKey: DayKey
  ) => {
    const therapist = schedules[targetTherapistKey];
    if (!therapist) {
      onShowToast('Target therapist not found', 'error');
      return;
    }

    const slotIndex = therapist.slots.findIndex((s) => s.id === slotId);
    if (slotIndex === -1) {
      onShowToast('Target slot not found', 'error');
      return;
    }

    const targetSlot = therapist.slots[slotIndex];
    const previousOccupant = targetSlot[dayKey] || '';
    const dayLabel = DAYS_LIST.find((d) => d.key === dayKey)?.label || dayKey.toUpperCase();

    // 1. Update Schedule Slot
    const updatedSlots = [...therapist.slots];
    updatedSlots[slotIndex] = {
      ...targetSlot,
      [dayKey]: entry.patientName,
      syncStatus: 'pending',
      updatedAt: new Date().toISOString(),
    };

    const nextSchedules: ScheduleMap = {
      ...schedules,
      [targetTherapistKey]: {
        ...therapist,
        slots: updatedSlots,
      },
    };

    // 2. Mark Waitlist Entry as Scheduled
    const updatedWaitlistEntry: WaitlistEntry = {
      ...entry,
      status: 'scheduled',
      assignedSlotInfo: {
        therapistKey: targetTherapistKey,
        therapistName: therapist.title,
        day: dayKey,
        time: targetSlot.time,
        slotId: targetSlot.id,
        assignedAt: new Date().toISOString(),
        assignedBy: currentUser.name,
      },
    };

    const nextWaitlist = waitlist.map((w) => (w.id === entry.id ? updatedWaitlistEntry : w));

    // 3. Audit Log
    const auditEntry: AuditLogEntry = {
      id: generateUUID(),
      timestamp: new Date().toISOString(),
      formattedTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      userName: currentUser.name,
      userRole: currentUser.role,
      actionType: 'WAITLIST_ASSIGN',
      title: `Assigned Waitlist: ${entry.patientName} → ${therapist.title}`,
      details: `Allocated ${entry.patientName} (${entry.category}) into ${therapist.title}'s schedule on ${dayLabel} at ${targetSlot.time}`,
      entityName: entry.patientName,
      therapistKey: targetTherapistKey,
    };

    // Push updates
    onUpdateSchedules(nextSchedules, auditEntry);
    onUpdateWaitlist(nextWaitlist, undefined);

    onShowToast(
      `✓ Successfully assigned ${entry.patientName} to ${therapist.title} (${dayLabel} ${targetSlot.time})`,
      'success'
    );

    setDraggedEntry(null);
    setDragOverTarget(null);
    setAssigningEntry(null);
  };

  const handleDropOnSlot = (e: React.DragEvent, slotId: string, dayKey: DayKey) => {
    e.preventDefault();
    setDragOverTarget(null);

    let droppedEntry = draggedEntry;
    if (!droppedEntry) {
      try {
        const raw = e.dataTransfer.getData('application/therapy-waitlist');
        if (raw) droppedEntry = JSON.parse(raw);
      } catch (err) {}
    }

    if (!droppedEntry) {
      onShowToast('Could not read waitlist patient details', 'error');
      return;
    }

    executeAssignment(droppedEntry, selectedTherapistKey, slotId, dayKey);
  };

  // Export Waitlist CSV
  const handleExportCsv = () => {
    let csv = 'Patient Name,Age,Contact,Guardian,Category,Priority,Preferred Therapist,Preferred Days,Preferred Time,Status,Registered At,Registered By,Assigned Info,Notes\n';
    waitlist.forEach((w) => {
      const assigned = w.assignedSlotInfo
        ? `${w.assignedSlotInfo.therapistName} | ${w.assignedSlotInfo.day.toUpperCase()} ${w.assignedSlotInfo.time}`
        : 'None';
      csv += `"${w.patientName}","${w.age || ''}","${w.contactNumber || ''}","${w.guardianName || ''}","${w.category}","${w.priority}","${w.preferredTherapistName || ''}","${(w.preferredDays || []).join(', ')}","${w.preferredTime || ''}","${w.status}","${w.registeredAt}","${w.registeredByName || w.registeredBy}","${assigned}","${(w.notes || '').replace(/"/g, '""')}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `TherapyHub_Waitlist_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    onShowToast('Waitlist CSV exported successfully', 'success');
  };

  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* 1. Header Banner */}
      <div
        className={`rounded-3xl p-6 text-white shadow-xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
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
            : 'bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-950 border-slate-800'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="p-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0 w-fit">
            <Clock className="w-8 h-8 text-cyan-300" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-0.5 bg-white/10 backdrop-blur-md rounded-full text-xs font-semibold text-cyan-200 border border-white/10 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>PECHS Campus Triage Hub</span>
              </span>
              <span className="px-3 py-0.5 bg-cyan-500/20 backdrop-blur-md rounded-full text-xs font-bold text-cyan-300 border border-cyan-400/30">
                Live Drag & Drop Slot Allocation
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Patient Session Waitlist
            </h2>
            <p className="text-xs text-slate-300 font-medium">
              Register patients awaiting intake, triage therapy categories, and drag cards directly into open schedule slots.
            </p>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Waitlist</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={handleOpenAddForm}
              className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs transition-all shadow-lg shadow-cyan-950/40 flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Register Patient</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Metric Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div
          className={`p-4 rounded-2xl border ${
            isLight
              ? 'bg-white border-slate-200 shadow-sm text-slate-900'
              : isEmerald
              ? 'bg-[#061e18]/90 border-[#15463b] text-emerald-100'
              : isSapphire
              ? 'bg-[#081335]/90 border-indigo-950/80 text-indigo-100'
              : isAmethyst
              ? 'bg-[#150a24]/90 border-purple-950/80 text-purple-100'
              : 'bg-slate-900/80 border-slate-800 text-white'
          }`}
        >
          <div className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Total Registered</div>
          <div className={`text-2xl font-black font-mono tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>{stats.total}</div>
          <div className={`text-[10px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>All triage submissions</div>
        </div>

        <div
          className={`p-4 rounded-2xl border ${
            isLight
              ? 'bg-white border-slate-200 shadow-sm text-slate-900'
              : isEmerald
              ? 'bg-[#061e18]/90 border-[#15463b] text-emerald-100'
              : isSapphire
              ? 'bg-[#081335]/90 border-indigo-950/80 text-indigo-100'
              : isAmethyst
              ? 'bg-[#150a24]/90 border-purple-950/80 text-purple-100'
              : 'bg-slate-900/80 border-slate-800 text-white'
          }`}
        >
          <div className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Awaiting Slots (Active)</div>
          <div className={`text-2xl font-black font-mono tabular-nums mt-1 ${isLight ? 'text-sky-700' : 'text-cyan-400'}`}>{stats.waiting}</div>
          <div className={`text-[10px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>Ready for scheduling</div>
        </div>

        <div
          className={`p-4 rounded-2xl border ${
            isLight
              ? 'bg-white border-slate-200 shadow-sm text-slate-900'
              : isEmerald
              ? 'bg-[#061e18]/90 border-[#15463b] text-emerald-100'
              : isSapphire
              ? 'bg-[#081335]/90 border-indigo-950/80 text-indigo-100'
              : isAmethyst
              ? 'bg-[#150a24]/90 border-purple-950/80 text-purple-100'
              : 'bg-slate-900/80 border-slate-800 text-white'
          }`}
        >
          <div className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Urgent Priority</div>
          <div className={`text-2xl font-black font-mono tabular-nums mt-1 ${isLight ? 'text-rose-600' : 'text-rose-400'}`}>{stats.urgent}</div>
          <div className={`text-[10px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>Immediate slot needed</div>
        </div>

        <div
          className={`p-4 rounded-2xl border ${
            isLight
              ? 'bg-white border-slate-200 shadow-sm text-slate-900'
              : isEmerald
              ? 'bg-[#061e18]/90 border-[#15463b] text-emerald-100'
              : isSapphire
              ? 'bg-[#081335]/90 border-indigo-950/80 text-indigo-100'
              : isAmethyst
              ? 'bg-[#150a24]/90 border-purple-950/80 text-purple-100'
              : 'bg-slate-900/80 border-slate-800 text-white'
          }`}
        >
          <div className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Successfully Allocated</div>
          <div className={`text-2xl font-black font-mono tabular-nums mt-1 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>{stats.scheduled}</div>
          <div className={`text-[10px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>Assigned to sessions</div>
        </div>
      </div>

      {/* 3. Drag Instruction Helper Bar */}
      <div
        className={`px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
          isLight
            ? 'bg-sky-50 border-sky-200 text-sky-950'
            : 'bg-cyan-950/30 border-cyan-800/40 text-cyan-200'
        }`}
      >
        <div className="flex items-center gap-2">
          <Sparkles className={`w-4 h-4 shrink-0 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
          <span>
            <strong>Pro Tip:</strong> Grab any patient card on the left by the grip handle and <strong>drag & drop</strong> it into any empty slot on the right schedule grid to auto-assign!
          </span>
        </div>
        <div className={`hidden sm:flex items-center gap-1 font-mono text-[11px] ${isLight ? 'text-sky-700' : 'text-cyan-400'}`}>
          <span>Drop-to-Schedule</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      </div>

      {/* 4. Main Two-Column Interactive Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ================= LEFT COLUMN: PATIENT QUEUE (5 Cols) ================= */}
        <div className="lg:col-span-5 space-y-4">
          {/* Search & Filter Toolbar */}
          <div
            className={`p-4 rounded-2xl border space-y-3 ${
              isLight ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-900/80 border-slate-800'
            }`}
          >
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patient, phone, notes..."
                className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs font-semibold border ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900'
                    : 'bg-slate-950 border-slate-700 text-white'
                }`}
              />
            </div>

            {/* Status Pills */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 text-xs">
              {(
                [
                  { id: 'waiting', label: `Waiting (${stats.waiting})` },
                  { id: 'all', label: `All (${stats.total})` },
                  { id: 'scheduled', label: `Scheduled (${stats.scheduled})` },
                  { id: 'cancelled', label: `Cancelled (${stats.cancelled})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Category & Priority Filters */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold ${
                  isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                }`}
              >
                <option value="all">All Disciplines</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold ${
                  isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                }`}
              >
                <option value="all">All Priorities</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p} Priority
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Patient Cards List */}
          <div className="space-y-3 max-h-[700px] overflow-y-auto pr-1">
            {filteredWaitlist.length === 0 ? (
              <div
                className={`p-8 text-center rounded-2xl border space-y-2 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <Clock className="w-8 h-8 text-slate-500 mx-auto" />
                <div className={`text-sm font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>No Waitlist Patients Found</div>
                <p className="text-xs text-slate-500">
                  Try adjusting your search filters or click "+ Register Patient" to add a new triage intake.
                </p>
              </div>
            ) : (
              filteredWaitlist.map((entry) => {
                const isScheduled = entry.status === 'scheduled';
                const isUrgent = entry.priority === 'Urgent';
                const isBeingDragged = draggedEntry?.id === entry.id;

                return (
                  <div
                    key={entry.id}
                    draggable={!isScheduled}
                    onDragStart={(e) => handleDragStart(e, entry)}
                    onDragEnd={handleDragEnd}
                    className={`group relative rounded-2xl border p-4 transition-all ${
                      isBeingDragged
                        ? 'opacity-40 border-cyan-500 scale-[0.98]'
                        : isScheduled
                        ? isLight
                          ? 'bg-slate-50/80 border-slate-200 opacity-85'
                          : 'bg-slate-950/40 border-slate-800/80 opacity-85'
                        : isLight
                        ? 'bg-white border-slate-200 hover:border-sky-500 hover:shadow-md cursor-grab active:cursor-grabbing'
                        : 'bg-slate-900/90 border-slate-800 hover:border-cyan-500 hover:shadow-xl cursor-grab active:cursor-grabbing'
                    }`}
                  >
                    {/* Header Row: Patient Name & Priority Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {!isScheduled && (
                          <div className={`p-1 transition-colors ${isLight ? 'text-slate-400 group-hover:text-sky-600' : 'text-slate-500 group-hover:text-cyan-400'}`}>
                            <GripVertical className="w-4 h-4" />
                          </div>
                        )}
                        <div>
                          <h4 className={`text-sm font-black flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            <span>{entry.patientName}</span>
                            {entry.age && (
                              <span className={`text-[11px] font-normal ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                                ({entry.age})
                              </span>
                            )}
                          </h4>
                          <div className={`text-xs font-semibold mt-0.5 ${isLight ? 'text-sky-700' : 'text-cyan-400'}`}>
                            {entry.category}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                            isUrgent
                              ? isLight
                                ? 'bg-rose-50 text-rose-700 border-rose-300'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              : entry.priority === 'Standard'
                              ? isLight
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : isLight
                              ? 'bg-sky-50 text-sky-700 border-sky-300'
                              : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                          }`}
                        >
                          {entry.priority}
                        </span>

                        <span
                          className={`text-[10px] font-semibold ${
                            isScheduled
                              ? isLight ? 'text-emerald-700' : 'text-emerald-400'
                              : isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {isScheduled ? '● Scheduled' : '○ Waiting'}
                        </span>
                      </div>
                    </div>

                    {/* Contact & Guardian Details */}
                    {(entry.contactNumber || entry.guardianName) && (
                      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mt-2 pt-2 border-t ${
                        isLight ? 'text-slate-600 border-slate-200' : 'text-slate-400 border-slate-800/40'
                      }`}>
                        {entry.contactNumber && (
                          <span className="flex items-center gap-1 font-mono text-[11px]">
                            <Phone className={`w-3 h-3 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
                            {entry.contactNumber}
                          </span>
                        )}
                        {entry.guardianName && (
                          <span className="flex items-center gap-1">
                            <User className="w-3 h-3 text-slate-400" />
                            {entry.guardianName}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Preferences: Preferred Days & Therapist */}
                    <div className={`text-[11px] mt-2 space-y-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      <div>
                        Prefers:{' '}
                        <strong className={isLight ? 'text-slate-900' : 'text-slate-200'}>
                          {entry.preferredTherapistName || 'Any Specialist'}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1">
                        <span>Timing:</span>
                        <span className={`font-medium ${isLight ? 'text-sky-700' : 'text-cyan-300'}`}>
                          {entry.preferredTime || 'Flexible'}
                        </span>
                        {entry.preferredDays && entry.preferredDays.length > 0 && (
                          <span className="text-slate-500">
                            • ({(entry.preferredDays || []).map((d) => d.toUpperCase()).join(', ')})
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Clinical Notes */}
                    {entry.notes && (
                      <p className={`text-[11px] italic mt-2 p-2 rounded-xl border ${
                        isLight
                          ? 'text-slate-700 bg-slate-50 border-slate-200'
                          : 'text-slate-300 bg-black/20 border-white/5'
                      }`}>
                        "{entry.notes}"
                      </p>
                    )}

                    {/* Assigned Info if Scheduled */}
                    {entry.assignedSlotInfo && (
                      <div className={`mt-2.5 p-2 rounded-xl border text-xs flex items-center justify-between ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                      }`}>
                        <div>
                          <div className="font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Assigned to {entry.assignedSlotInfo.therapistName}</span>
                          </div>
                          <div className={`text-[11px] font-mono ${isLight ? 'text-emerald-700' : 'text-emerald-400/80'}`}>
                            {entry.assignedSlotInfo.day.toUpperCase()} • {entry.assignedSlotInfo.time}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRevertToWaiting(entry)}
                          className={`text-[10px] underline cursor-pointer ${
                            isLight ? 'text-emerald-700 hover:text-emerald-950' : 'text-emerald-400 hover:text-white'
                          }`}
                          title="Revert back to waiting queue"
                        >
                          Revert
                        </button>
                      </div>
                    )}

                    {/* Card Actions (Admins) */}
                    {isAdmin && (
                      <div className={`flex items-center justify-between pt-2.5 mt-2.5 border-t text-xs ${
                        isLight ? 'border-slate-200' : 'border-slate-800/40'
                      }`}>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditForm(entry)}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isLight
                                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800'
                            }`}
                            title="Edit details"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingEntry(entry)}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isLight
                                ? 'text-slate-500 hover:text-rose-700 hover:bg-rose-50'
                                : 'text-slate-400 hover:text-rose-400 hover:bg-rose-950/40'
                            }`}
                            title="Remove from waitlist"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {!isScheduled && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssigningEntry(entry);
                              setAssignTargetTherapist(selectedTherapistKey);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                              isLight
                                ? 'bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border-sky-300'
                                : 'bg-cyan-600/30 hover:bg-cyan-600 text-cyan-300 hover:text-white border-cyan-500/40'
                            }`}
                            title="Manually assign to slot"
                          >
                            <span>Assign to Slot</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* ================= RIGHT COLUMN: INTERACTIVE ALLOCATION GRID (7 Cols) ================= */}
        <div className="lg:col-span-7 space-y-4">
          <div
            className={`p-5 rounded-3xl border space-y-4 ${
              isLight ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-900/90 border-slate-800'
            }`}
          >
            {/* Therapist Selector Header */}
            <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b ${
              isLight ? 'border-slate-200' : 'border-slate-800/60'
            }`}>
              <div>
                <span className={`text-[10px] font-bold uppercase tracking-wider block mb-0.5 ${
                  isLight ? 'text-sky-700' : 'text-cyan-400'
                }`}>
                  Target Schedule Matrix
                </span>
                <h3 className={`text-lg font-black flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  <span>{activeTherapist?.title || 'Therapist Matrix'}</span>
                  {activeTherapist?.department && (
                    <span className={`text-xs px-2.5 py-0.5 rounded-full border font-sans ${
                      isLight
                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                        : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'
                    }`}>
                      {activeTherapist.department}
                    </span>
                  )}
                </h3>
              </div>

              {/* Therapist Switcher Dropdown */}
              <div className="flex items-center gap-2">
                <label className={`text-xs whitespace-nowrap ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Specialist:</label>
                <select
                  value={selectedTherapistKey}
                  onChange={(e) => setSelectedTherapistKey(e.target.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-900'
                      : 'bg-slate-950 border-slate-700 text-white'
                  }`}
                >
                  {therapistList.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.title} ({t.department || 'Specialist'})
                    </option>
                  ))}
                </select>

                {onNavigateToSchedule && (
                  <button
                    type="button"
                    onClick={() => onNavigateToSchedule(selectedTherapistKey)}
                    className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                      isLight
                        ? 'border-slate-300 hover:bg-slate-100 text-slate-700'
                        : 'border-slate-700 hover:bg-slate-800 text-slate-300'
                    }`}
                    title="Open full schedule view"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Drop Indicator Prompt */}
            {draggedEntry && (
              <div className={`p-3 rounded-2xl border text-xs flex items-center gap-2 ${
                isLight
                  ? 'bg-sky-50 border-sky-300 text-sky-900'
                  : 'bg-cyan-500/10 border-cyan-400/40 text-cyan-300'
              }`}>
                <Sparkles className={`w-4 h-4 shrink-0 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
                <span>
                  Dragging <strong>"{draggedEntry.patientName}"</strong>. Drop onto any highlighted dashed cell below to lock in the appointment!
                </span>
              </div>
            )}

            {/* Schedule Slot Allocation Table */}
            <div className={`overflow-x-auto rounded-2xl border ${isLight ? 'border-slate-200' : 'border-slate-800/80'}`}>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr
                    className={`border-b ${
                      isLight
                        ? 'bg-slate-100 text-slate-700 border-slate-200'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    <th className="py-2.5 px-3 font-bold w-24">Timing</th>
                    {DAYS_LIST.map((d) => (
                      <th key={d.key} className="py-2.5 px-2 font-bold text-center">
                        {d.label.slice(0, 3)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/40'}`}>
                  {(!activeTherapist || activeTherapist.slots.length === 0) ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No slots configured for this specialist.
                      </td>
                    </tr>
                  ) : (
                    activeTherapist.slots.map((slot) => {
                      return (
                        <tr key={slot.id} className={`transition-colors ${isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/20'}`}>
                          {/* Timing Cell */}
                          <td className={`py-2.5 px-3 font-mono text-[11px] font-bold whitespace-nowrap ${
                            isLight ? 'text-slate-700 bg-slate-50' : 'text-slate-400 bg-slate-950/40'
                          }`}>
                            {slot.time}
                          </td>

                          {/* Day Cells with Drop Targets */}
                          {DAYS_LIST.map((d) => {
                            const patientInSlot = (slot[d.key] || '').trim();
                            const isBreak = patientInSlot.toUpperCase().includes('BREAK');
                            const isEmpty = !patientInSlot || patientInSlot === '-' || patientInSlot === '';
                            const targetId = `${slot.id}_${d.key}`;
                            const isOver = dragOverTarget === targetId;

                            if (isBreak) {
                              return (
                                <td
                                  key={d.key}
                                  className={`py-2 px-2 text-center text-[10px] font-bold select-none ${
                                    isLight ? 'text-amber-700 bg-amber-50' : 'text-amber-500/70 bg-amber-500/5'
                                  }`}
                                >
                                  BREAK
                                </td>
                              );
                            }

                            if (isEmpty) {
                              return (
                                <td
                                  key={d.key}
                                  onDragOver={(e) => handleDragOverSlot(e, targetId)}
                                  onDragLeave={(e) => handleDragLeaveSlot(e, targetId)}
                                  onDrop={(e) => handleDropOnSlot(e, slot.id, d.key)}
                                  className={`py-2 px-1 text-center transition-all ${
                                    isOver
                                      ? isLight
                                        ? 'bg-sky-100 border-2 border-dashed border-sky-500 shadow-sm'
                                        : 'bg-cyan-500/30 border-2 border-dashed border-cyan-400 shadow-lg'
                                      : draggedEntry
                                      ? isLight
                                        ? 'bg-sky-50/70 border border-dashed border-sky-300 hover:bg-sky-100 cursor-pointer'
                                        : 'bg-cyan-950/20 border border-dashed border-cyan-500/40 hover:bg-cyan-900/30 cursor-pointer'
                                      : isLight
                                      ? 'hover:bg-slate-100'
                                      : 'hover:bg-slate-800/30'
                                  }`}
                                >
                                  {isOver ? (
                                    <span className={`text-[10px] font-bold block py-1 ${isLight ? 'text-sky-800' : 'text-cyan-300'}`}>
                                      Release to Assign!
                                    </span>
                                  ) : (
                                    <span className={`text-[10px] block py-1 font-mono ${isLight ? 'text-slate-400' : 'text-slate-600'}`}>
                                      + Empty
                                    </span>
                                  )}
                                </td>
                              );
                            }

                            // Filled Slot
                            return (
                              <td
                                key={d.key}
                                className={`py-2 px-2 text-center text-[11px] font-bold select-none ${
                                  isLight ? 'text-slate-900 bg-slate-50/60' : 'text-slate-200 bg-slate-900/40'
                                }`}
                              >
                                <span className={`block truncate max-w-[90px] mx-auto ${isLight ? 'text-slate-900' : 'text-slate-200'}`} title={patientInSlot}>
                                  {patientInSlot}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* ================= MODAL: REGISTER / EDIT PATIENT ON WAITLIST ================= */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div
            className={`w-full max-w-lg rounded-2xl shadow-2xl border p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
            }`}
          >
            <div className={`flex items-center justify-between pb-3 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
              <div className="flex items-center gap-2">
                <Clock className={`w-5 h-5 ${isLight ? 'text-sky-600' : 'text-cyan-400'}`} />
                <h3 className="text-base font-bold">
                  {editingEntry ? 'Edit Waitlist Record' : 'Register Patient on Waitlist'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className={`p-1 rounded-xl cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white'}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-3.5 text-xs">
              {/* Patient Name & Age */}
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Patient Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.patientName}
                    onChange={(e) => setFormData({ ...formData, patientName: e.target.value })}
                    placeholder="e.g. Ayan Ahmed"
                    className={`w-full px-3 py-2 rounded-xl border font-bold ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  />
                </div>
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Age</label>
                  <input
                    type="text"
                    value={formData.age}
                    onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                    placeholder="e.g. 5 yrs"
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  />
                </div>
              </div>

              {/* Contact & Guardian */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Contact Phone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={formData.contactNumber}
                    onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
                    placeholder="e.g. 0300 1234567"
                    className={`w-full px-3 py-2 rounded-xl border font-mono ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  />
                </div>
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Parent / Guardian Name
                  </label>
                  <input
                    type="text"
                    value={formData.guardianName}
                    onChange={(e) => setFormData({ ...formData, guardianName: e.target.value })}
                    placeholder="e.g. Mrs. Fatima"
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  />
                </div>
              </div>

              {/* Therapy Category & Priority */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Therapy Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className={`w-full px-3 py-2 rounded-xl border font-bold ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Priority Level *</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                    className={`w-full px-3 py-2 rounded-xl border font-bold ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p} Priority
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Preferred Specialist & Preferred Timing */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Preferred Specialist
                  </label>
                  <select
                    value={formData.preferredTherapistKey}
                    onChange={(e) =>
                      setFormData({ ...formData, preferredTherapistKey: e.target.value })
                    }
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  >
                    <option value="any">Any Qualified Therapist</option>
                    {therapistList.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.title} ({t.department || 'Specialist'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Preferred Timing</label>
                  <input
                    type="text"
                    value={formData.preferredTime}
                    onChange={(e) => setFormData({ ...formData, preferredTime: e.target.value })}
                    placeholder="e.g. Morning or 11:15 AM - 12:00 PM"
                    className={`w-full px-3 py-2 rounded-xl border ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  />
                </div>
              </div>

              {/* Preferred Days Multi-Select */}
              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Preferred Days of Week
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_LIST.map((d) => {
                    const isSelected = formData.preferredDays.includes(d.key);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => {
                          const next = isSelected
                            ? formData.preferredDays.filter((x) => x !== d.key)
                            : [...formData.preferredDays, d.key];
                          setFormData({ ...formData, preferredDays: next });
                        }}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-600 text-white shadow-xs'
                            : isLight
                            ? 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clinical Notes */}
              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Clinical Intake Notes / Complaint
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="e.g. Speech articulation assessment referral, prefers morning slot"
                  className={`w-full px-3 py-2 rounded-xl border ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                  }`}
                />
              </div>

              {/* Submit Buttons */}
              <div className={`pt-3 flex gap-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className={`flex-1 py-2.5 rounded-xl border font-semibold cursor-pointer ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer shadow-md"
                >
                  {editingEntry ? 'Save Changes' : 'Register Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: MANUAL QUICK ASSIGNMENT DIALOG ================= */}
      {assigningEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`w-full max-w-md rounded-2xl shadow-2xl border p-6 space-y-4 ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
            }`}
          >
            <div className={`flex items-center justify-between pb-3 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
              <div>
                <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Manual Slot Assignment</h3>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Assign <strong className={isLight ? 'text-sky-700' : 'text-cyan-400'}>{assigningEntry.patientName}</strong> to a schedule slot
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssigningEntry(null)}
                className={`p-1 rounded-xl cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white'}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Target Specialist</label>
                <select
                  value={assignTargetTherapist}
                  onChange={(e) => {
                    setAssignTargetTherapist(e.target.value);
                    setAssignTargetSlotId('');
                  }}
                  className={`w-full px-3 py-2 rounded-xl border font-bold ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                  }`}
                >
                  {therapistList.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.title} ({t.department || 'Specialist'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Day of Week</label>
                <select
                  value={assignTargetDay}
                  onChange={(e) => {
                    setAssignTargetDay(e.target.value as DayKey);
                    setAssignTargetSlotId('');
                  }}
                  className={`w-full px-3 py-2 rounded-xl border font-bold ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                  }`}
                >
                  {DAYS_LIST.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Available Open Slot
                </label>
                {(() => {
                  const targetTherapistObj = schedules[assignTargetTherapist];
                  const slots = targetTherapistObj?.slots || [];
                  const openSlots = slots.filter((s) => {
                    const occupant = (s[assignTargetDay] || '').trim();
                    return !occupant || occupant === '-' || occupant === '';
                  });

                  if (openSlots.length === 0) {
                    return (
                      <div className={`p-3 rounded-xl border text-xs ${
                        isLight ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                      }`}>
                        No empty slots available on {assignTargetDay.toUpperCase()} for this specialist.
                      </div>
                    );
                  }

                  return (
                    <select
                      value={assignTargetSlotId || openSlots[0]?.id || ''}
                      onChange={(e) => setAssignTargetSlotId(e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl border font-mono font-bold ${
                        isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-700 text-white'
                      }`}
                    >
                      {openSlots.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.time}
                        </option>
                      ))}
                    </select>
                  );
                })()}
              </div>

              <div className={`pt-3 flex gap-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <button
                  type="button"
                  onClick={() => setAssigningEntry(null)}
                  className={`flex-1 py-2.5 rounded-xl border font-semibold cursor-pointer ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetTherapistObj = schedules[assignTargetTherapist];
                    const openSlots = (targetTherapistObj?.slots || []).filter((s) => {
                      const occupant = (s[assignTargetDay] || '').trim();
                      return !occupant || occupant === '-' || occupant === '';
                    });
                    const finalSlotId = assignTargetSlotId || openSlots[0]?.id;
                    if (!finalSlotId) {
                      onShowToast('Please select a valid empty slot', 'warning');
                      return;
                    }
                    executeAssignment(assigningEntry, assignTargetTherapist, finalSlotId, assignTargetDay);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer shadow-md"
                >
                  Confirm Assignment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: DELETE WAITLIST RECORD CONFIRMATION ================= */}
      {deletingEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`w-full max-w-sm rounded-2xl shadow-2xl border p-5 space-y-4 ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
            }`}
          >
            <div className={`flex items-center gap-3 ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
              <div className={`p-2 rounded-xl border ${isLight ? 'bg-rose-50 border-rose-200' : 'bg-rose-500/10 border-rose-500/20'}`}>
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Remove Patient Record</h3>
            </div>

            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              Are you sure you want to remove <strong>"{deletingEntry.patientName}"</strong> from the waitlist registry? This action will be audited.
            </p>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingEntry(null)}
                className={`flex-1 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLight
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteWaitlistEntry(deletingEntry)}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shadow-md"
              >
                Yes, Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
