import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Users,
  Clock,
  MapPin,
  MessageSquare,
  UploadCloud,
  Wallet,
  FileText,
  UserPlus,
  Trash2,
  LogOut,
  SlidersHorizontal,
  CheckCircle2,
  Coffee,
  X,
  FileSpreadsheet,
  KeyRound,
  ShieldCheck,
  Building2,
  Palette,
  Sun,
  Moon,
  Leaf,
  Sparkles,
  Gem,
  Compass,
  UserCog,
  Settings,
  Star,
  Lock,
  ChevronDown,
  Layers,
  Activity,
  Sliders,
  Search,
} from 'lucide-react';
import {
  UserAccount,
  TherapistSchedule,
  PortalTheme,
  ActivePortalTab,
  BranchId,
  isZohaibAdmin,
} from '../types';
import { isParentScheduleEntry } from '../utils/scheduleUtils';

interface SidebarProps {
  currentUser: UserAccount;
  allTherapists: TherapistSchedule[];
  selectedKey: string;
  onSelectTherapist: (key: string) => void;
  onOpenAddTherapist: () => void;
  onOpenManageUsers: () => void;
  onOpenEditCurrentTherapist?: () => void;
  onOpenSettingsTab?: (tab: 'profile' | 'theme' | 'shifts' | 'security' | 'accounts') => void;
  onDeleteTherapist: (key: string) => void;
  stats: {
    totalSlots: number;
    bookedSlots: number;
    openSlots: number;
    breakSlots: number;
    uniquePatients: number;
  };
  hideEmptyCells: boolean;
  onToggleHideEmptyCells: (val: boolean) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onExportAllCsv: () => void;
  theme: PortalTheme;
  onSelectTheme: (t: PortalTheme) => void;
  activeTab: ActivePortalTab;
  onSelectTab: (t: ActivePortalTab) => void;
  activeBranch: BranchId;
  onSelectBranch: (b: BranchId) => void;
  onOpenDualReceipt?: () => void;
  waitlistCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentUser,
  allTherapists,
  selectedKey,
  onSelectTherapist,
  onOpenAddTherapist,
  onOpenManageUsers,
  onOpenEditCurrentTherapist,
  onOpenSettingsTab,
  onDeleteTherapist,
  stats,
  hideEmptyCells,
  onToggleHideEmptyCells,
  onLogout,
  mobileOpen,
  onCloseMobile,
  onExportAllCsv,
  theme,
  onSelectTheme,
  activeTab,
  onSelectTab,
  activeBranch,
  onSelectBranch,
  onOpenDualReceipt,
  waitlistCount = 0,
}) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.category === 'admin';
  const isManagement = currentUser.role === 'management' || currentUser.category === 'management';
  const isPrivileged = isAdmin || isManagement;
  const activeCapacity = Math.max(0, stats.totalSlots - stats.breakSlots);
  const bookedPercent = activeCapacity > 0 ? Math.round((stats.bookedSlots / activeCapacity) * 100) : 0;

  // Therapist Quick Search State
  const [therapistSearch, setTherapistSearch] = useState('');

  // Theme styling definitions
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  // Base background & border for the sidebar
  const asideBg = isWarmLinen
    ? 'bg-[#fcfbf7] border-[#e7e3d8] text-stone-900 shadow-xl'
    : isLight
    ? 'bg-white border-slate-200/90 text-slate-900 shadow-xl'
    : isObsidian
    ? 'bg-black border-neutral-800 text-neutral-100 shadow-2xl'
    : isEmerald
    ? 'bg-[#061814]/98 border-[#15463b] text-emerald-50 shadow-2xl'
    : isSapphire
    ? 'bg-[#070e24]/98 border-indigo-950/80 text-white shadow-2xl'
    : isAmethyst
    ? 'bg-[#0f071c]/98 border-purple-950/80 text-white shadow-2xl'
    : isNordic
    ? 'bg-[#0f1726]/98 border-slate-700/60 text-slate-100 shadow-xl'
    : 'bg-[#0a0f1d]/98 border-slate-800 text-slate-100 shadow-2xl';

  // Inner card surfaces
  const surfaceBg = isWarmLinen
    ? 'bg-[#f4f1ea] border-[#e2ddd1] text-stone-800 shadow-xs'
    : isLight
    ? 'bg-slate-50 border-slate-200/80 text-slate-800 shadow-xs'
    : isObsidian
    ? 'bg-neutral-900/90 border-neutral-800 text-neutral-200'
    : isEmerald
    ? 'bg-[#09251e]/60 border-[#15463b]/80 text-emerald-100'
    : isSapphire
    ? 'bg-[#0c163a]/60 border-indigo-900/50 text-indigo-100'
    : isAmethyst
    ? 'bg-[#180b2b]/60 border-purple-900/50 text-purple-100'
    : isNordic
    ? 'bg-[#152033]/60 border-slate-700/50 text-slate-100'
    : 'bg-slate-900/70 border-slate-800 text-slate-200';

  // Filter therapists by search query (Strictly locked to logged in user for non-admin clinical staff)
  const filteredTherapists = useMemo(() => {
    const cleanTherapists = allTherapists.filter((t) => !isParentScheduleEntry(t.key, t));
    const isSpecialistViewer = isPrivileged || currentUser.role !== 'staff';
    const baseList = isSpecialistViewer
      ? cleanTherapists
      : cleanTherapists.filter(
          (t) =>
            (currentUser.staffKey && t.key === currentUser.staffKey) ||
            (t.title && t.title.toLowerCase().trim() === (currentUser.name || '').toLowerCase().trim())
        );
    if (!therapistSearch.trim()) return baseList;
    const q = therapistSearch.toLowerCase().trim();
    return baseList.filter((t) => {
      if (!t) return false;
      const name = (t.title || t.key || '').toLowerCase();
      const dept = (t.department || '').toLowerCase();
      const shift = (t.shift || '').toLowerCase();
      const branch = (t.branch || '').toLowerCase();
      return name.includes(q) || dept.includes(q) || shift.includes(q) || branch.includes(q);
    });
  }, [allTherapists, therapistSearch, isPrivileged, currentUser.role, currentUser.staffKey, currentUser.name]);

  const visibleRosterCount = useMemo(() => {
    const clean = allTherapists.filter((t) => !isParentScheduleEntry(t.key, t));
    if (isPrivileged || currentUser.role !== 'staff') return clean.length;
    return clean.filter(
      (t) =>
        (currentUser.staffKey && t.key === currentUser.staffKey) ||
        (t.title && t.title.toLowerCase().trim() === (currentUser.name || '').toLowerCase().trim())
    ).length;
  }, [allTherapists, isPrivileged, currentUser.role, currentUser.staffKey, currentUser.name]);

  // Navigation Item Styling helper (Executive Clinical Standard)
  const getNavItemClass = (isActive: boolean) => {
    if (isActive) {
      if (isLight) {
        return 'bg-gradient-to-r from-sky-50 to-blue-50/70 text-sky-950 font-bold border border-sky-300 shadow-xs ring-1 ring-sky-400/30';
      }
      if (isEmerald) {
        return 'bg-gradient-to-r from-emerald-500/20 via-emerald-500/10 to-transparent text-emerald-100 font-bold border border-emerald-500/40 shadow-xs ring-1 ring-emerald-400/20';
      }
      if (isSapphire) {
        return 'bg-gradient-to-r from-indigo-500/20 via-blue-500/10 to-transparent text-indigo-100 font-bold border border-indigo-500/40 shadow-xs ring-1 ring-indigo-400/20';
      }
      if (isAmethyst) {
        return 'bg-gradient-to-r from-purple-500/20 via-pink-500/10 to-transparent text-purple-100 font-bold border border-purple-500/40 shadow-xs ring-1 ring-purple-400/20';
      }
      if (isNordic) {
        return 'bg-gradient-to-r from-cyan-500/20 via-slate-500/10 to-transparent text-cyan-100 font-bold border border-cyan-500/40 shadow-xs ring-1 ring-cyan-400/20';
      }
      return 'bg-gradient-to-r from-cyan-500/20 via-teal-500/10 to-transparent text-white font-bold border border-cyan-500/40 shadow-xs ring-1 ring-cyan-400/30';
    }

    if (isLight) {
      return 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent font-medium transition-all';
    }
    return 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 hover:border-slate-700/60 border border-transparent font-medium transition-all';
  };

  // Permission checks
  const canSeeWaitlist = isAdmin || ((currentUser.permissions?.waitlist ?? currentUser.permissions?.canAccessWaitlist) !== false);
  const canSeeAttendance = isAdmin || ((currentUser.permissions?.attendance ?? currentUser.permissions?.canAccessAttendance) !== false);
  const canSeePatientAttendance = isAdmin || ((currentUser.permissions?.patientAttendance ?? currentUser.permissions?.canAccessPatientAttendance) !== false);
  const canSeeMessages = isAdmin || ((currentUser.permissions?.chat ?? currentUser.permissions?.canAccessMessages) !== false);
  const canSeeDocuments = isAdmin || ((currentUser.permissions?.files ?? currentUser.permissions?.canAccessDocuments) !== false);

  const selectedTherapist = allTherapists.find((t) => t.key === selectedKey);

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-40 lg:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      <aside
        className={`nav sidebar fixed top-0 bottom-0 left-0 z-40 w-72 lg:w-80 ${asideBg} border-r flex flex-col transition-transform duration-250 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } no-print select-none`}
      >
        {/* 1. BRAND HEADER */}
        <div
          className={`p-4 border-b flex items-center justify-between shrink-0 ${
            isLight ? 'border-slate-200/90 bg-slate-50/80' : 'border-slate-800/90 bg-black/20'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-1 rounded-xl bg-white shadow-sm border border-slate-200 flex items-center justify-center shrink-0">
              <img
                src="/therapy-hub-logo.jpg"
                alt="Therapy Hub Logo"
                referrerPolicy="no-referrer"
                className="h-9 w-auto object-contain rounded-md"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-extrabold text-sm sm:text-base tracking-tight truncate">
                  Therapy Hub
                </h1>
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded font-mono shrink-0 ${
                    isLight ? 'bg-cyan-100 text-cyan-800' : 'bg-cyan-500/20 text-cyan-400'
                  }`}
                >
                  PORTAL
                </span>
              </div>
              <div
                className={`flex items-center gap-1 text-[11px] font-medium truncate mt-0.5 ${
                  isLight ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                <Building2 className="w-3 h-3 text-cyan-500 shrink-0" />
                <span className="truncate">
                  {activeBranch === 'johar'
                    ? 'Johar Main Branch'
                    : activeBranch === 'pechs'
                    ? 'PECHS Campus'
                    : 'All Clinic Campuses'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className={`lg:hidden p-1.5 rounded-xl transition-colors cursor-pointer ${
              isLight ? 'text-slate-500 hover:bg-slate-200' : 'text-slate-400 hover:bg-slate-800'
            }`}
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ========================================================================= */}
        {/* 2. CAMPUS BRANCH SELECTOR (Modern Segments - Strictly Admin Zohaib Only) */}
        {/* ========================================================================= */}
        <div className="px-3 pt-3 pb-1 shrink-0">
          {isZohaibAdmin(currentUser) ? (
            <div className={`p-1 rounded-xl border flex items-center gap-1 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/30 border-slate-800/80'
            }`}>
              <button
                type="button"
                onClick={() => onSelectBranch('johar')}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  activeBranch === 'johar'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
                title="Johar Branch (Main Branch & Head Office)"
              >
                <Star className="w-3 h-3 text-amber-300 fill-amber-300 shrink-0" />
                <span>Johar</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectBranch('pechs')}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  activeBranch === 'pechs'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-xs'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
                title="PECHS Branch Campus"
              >
                <Building2 className="w-3 h-3 text-cyan-300 shrink-0" />
                <span>PECHS</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectBranch('all')}
                className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  activeBranch === 'all'
                    ? 'bg-slate-700 text-white shadow-xs'
                    : isLight
                    ? 'text-slate-500 hover:text-slate-900 hover:bg-white/80'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
                title="Consolidated Network View (Admin Zohaib Only)"
              >
                All
              </button>
            </div>
          ) : (
            <div className={`px-3 py-2 rounded-xl border flex items-center justify-between text-xs ${surfaceBg}`}>
              <div className="flex items-center gap-1.5 min-w-0">
                <Building2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="font-bold truncate">
                  {activeBranch === 'johar' ? 'Johar Main Branch' : 'PECHS Campus'}
                </span>
              </div>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md flex items-center gap-1 shrink-0 ${
                isLight ? 'bg-slate-200/80 text-slate-700' : 'bg-slate-800 text-slate-300'
              }`}>
                <Lock className="w-2.5 h-2.5 text-slate-400" />
                Assigned Facility
              </span>
            </div>
          )}
        </div>

        {/* ========================================================================= */}
        {/* 2.5 QUICK THERAPIST & DEPARTMENT SEARCH BAR (Admin Only) */}
        {/* ========================================================================= */}
        {isAdmin && (
          <div className="px-3 pt-2 pb-1 shrink-0">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                isLight ? 'text-slate-400' : 'text-slate-500'
              }`} />
              <input
                type="text"
                value={therapistSearch}
                onChange={(e) => setTherapistSearch(e.target.value)}
                placeholder="Filter therapist or dept..."
                className={`w-full pl-8.5 pr-7 py-2 rounded-xl text-xs font-medium border transition-all focus:outline-none ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 shadow-2xs'
                    : 'bg-slate-950/80 border-slate-700/80 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 shadow-2xs'
                }`}
              />
              {therapistSearch && (
                <button
                  type="button"
                  onClick={() => setTherapistSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md hover:bg-slate-500/20 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  title="Clear filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Live Search Quick Results Drawer when user is typing */}
            {therapistSearch.trim() && (
              <div className={`mt-2 p-2 rounded-2xl border max-h-52 overflow-y-auto space-y-1 shadow-xl z-20 ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700'
              }`}>
                <div className="flex items-center justify-between text-[10px] font-bold px-1.5 pb-1 border-b border-slate-500/20">
                  <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                    {filteredTherapists.length} Specialist{filteredTherapists.length === 1 ? '' : 's'} Found
                  </span>
                  <button
                    type="button"
                    onClick={() => setTherapistSearch('')}
                    className="text-cyan-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                {filteredTherapists.length === 0 ? (
                  <div className="text-center py-3 px-2">
                    <p className="text-[11px] text-slate-400">
                      No therapist matches "{therapistSearch}"
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Search by name or department (e.g. OT, SLT, PT)
                    </p>
                  </div>
                ) : (
                  filteredTherapists.map((t) => {
                    const isSelected = t.key === selectedKey;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => {
                          onSelectTherapist(t.key);
                          onSelectTab('schedules');
                          onCloseMobile();
                        }}
                        className={`w-full text-left p-2 rounded-xl text-xs transition-all flex items-center justify-between gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30'
                            : isLight
                            ? 'hover:bg-slate-100 text-slate-700'
                            : 'hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold text-xs">{t.title || t.key}</p>
                          <p className="text-[10px] text-slate-400 truncate">{t.department || 'Clinical'}</p>
                        </div>
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                          isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800 text-slate-400'
                        }`}>
                          {t.branch && t.branch.includes('PECHS') ? 'PECHS' : 'Johar'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. MAIN NAVIGATION LIST (5-Step Sequential Workflow) */}
        <div className="px-3 py-2 flex-1 space-y-4 overflow-y-auto overflow-x-hidden">
          {/* STEP 01: Scheduling & Intake */}
          <div className="space-y-1">
            <span
              className={`text-[10px] font-extrabold uppercase tracking-wider px-2 block ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              01. Scheduling & Intake
            </span>

            <button
              type="button"
              onClick={() => {
                onSelectTab('schedules');
                onCloseMobile();
              }}
              className={`w-full py-2 px-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${getNavItemClass(
                activeTab === 'schedules'
              )}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Calendar className="w-4 h-4 shrink-0 text-cyan-500" />
                <span className="truncate">Clinical Rosters</span>
              </div>
              <span
                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                  isLight ? 'bg-slate-200/80 text-slate-700 font-semibold' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {visibleRosterCount}
              </span>
            </button>

            {canSeeWaitlist && (
              <button
                type="button"
                onClick={() => {
                  onSelectTab('waitlist');
                  onCloseMobile();
                }}
                className={`w-full py-2 px-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${getNavItemClass(
                  activeTab === 'waitlist'
                )}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Clock className="w-4 h-4 shrink-0 text-amber-500" />
                  <span className="truncate">Waitlist & Triage</span>
                </div>
                {waitlistCount > 0 ? (
                  <span
                    className={`text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-md border ${
                      isLight
                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                        : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                    }`}
                  >
                    {waitlistCount}
                  </span>
                ) : (
                  <span
                    className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                      isLight ? 'bg-slate-200/80 text-slate-600' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    0
                  </span>
                )}
              </button>
            )}

            {/* Contextual Specialist Selector */}
            {activeTab === 'schedules' && (isPrivileged || currentUser.role !== 'staff') && (
              <div className={`mt-2 p-3 rounded-2xl border space-y-2 ${surfaceBg}`}>
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
                      isLight ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Selected Specialist</span>
                  </span>
                  {isPrivileged && (
                    <button
                      type="button"
                      onClick={onOpenAddTherapist}
                      className="text-[11px] font-bold text-cyan-600 hover:text-cyan-500 flex items-center gap-0.5 transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedKey}
                    onChange={(e) => onSelectTherapist(e.target.value)}
                    className={`w-full text-xs font-semibold rounded-xl p-2 border transition-colors cursor-pointer focus:outline-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-cyan-500'
                        : 'bg-slate-950 border-slate-700/80 text-white focus:border-cyan-500'
                    }`}
                  >
                    {(filteredTherapists.length > 0 ? filteredTherapists : allTherapists.filter((t) => !isParentScheduleEntry(t.key, t)))
                      .filter((t) => Boolean(t && (t.key || t.title) && !isParentScheduleEntry(t.key, t)))
                      .map((t, idx) => (
                        <option key={t.key ? `therapist-${t.key}-${idx}` : `therapist-${idx}`} value={t.key}>
                          {t.title || t.key} {t.branch ? `(${t.branch.includes('Johar') ? 'Johar' : 'PECHS'})` : ''}
                        </option>
                      ))}
                  </select>

                  {onOpenEditCurrentTherapist && isPrivileged && (
                    <button
                      type="button"
                      onClick={onOpenEditCurrentTherapist}
                      title="Edit Specialist Profile & Shift"
                      className={`p-2 rounded-xl border transition-all cursor-pointer shrink-0 ${
                        isLight
                          ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                          : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20'
                      }`}
                    >
                      <UserCog className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {allTherapists.length > 1 && isPrivileged && (
                    <button
                      type="button"
                      onClick={() => onDeleteTherapist(selectedKey)}
                      title="Delete Specialist Schedule"
                      className={`p-2 rounded-xl border transition-all cursor-pointer shrink-0 ${
                        isLight
                          ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {selectedTherapist && (
                  <div
                    className={`text-[10px] px-2 py-1 rounded-lg flex items-center justify-between ${
                      isLight ? 'bg-white border border-slate-200 text-slate-600' : 'bg-slate-950 text-slate-400'
                    }`}
                  >
                    <span className="truncate">{selectedTherapist.shift}</span>
                    <span className="font-semibold text-cyan-600 truncate ml-1">{selectedTherapist.department || 'Clinical'}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STEP 02: Daily Operations */}
          {(canSeePatientAttendance || canSeeAttendance) && (
            <div className="space-y-1 pt-1">
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wider px-2 block ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                02. Daily Operations
              </span>

              {canSeePatientAttendance && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('patient-attendance');
                    onCloseMobile();
                  }}
                  className={`w-full py-2 px-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${getNavItemClass(
                    activeTab === 'patient-attendance'
                  )}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Users className="w-4 h-4 shrink-0 text-indigo-500" />
                    <span className="truncate">Patient Register</span>
                  </div>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                      isLight ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/20 text-indigo-300'
                    }`}
                  >
                    Daily
                  </span>
                </button>
              )}

              {canSeeAttendance && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('attendance');
                    onCloseMobile();
                  }}
                  className={`w-full py-2 px-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${getNavItemClass(
                    activeTab === 'attendance'
                  )}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MapPin className="w-4 h-4 shrink-0 text-emerald-500" />
                    <span className="truncate">My Attendance</span>
                  </div>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded font-mono ${
                      isLight ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    GPS
                  </span>
                </button>
              )}
            </div>
          )}

          {/* STEP 03: Billing & Family Access (Admin Only) */}
          {isAdmin && (
            <div className="space-y-1 pt-1">
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wider px-2 block ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                03. Billing & Family Access
              </span>

              <button
                type="button"
                onClick={() => {
                  onSelectTab('erp');
                  onCloseMobile();
                }}
                className={`w-full py-2 px-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${getNavItemClass(
                  activeTab === 'erp'
                )}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Wallet className="w-4 h-4 shrink-0 text-amber-500" />
                  <span className="truncate">Mini ERP & Billing</span>
                </div>
                <span
                  className={`text-[9px] font-black px-1.5 py-0.5 rounded border font-mono ${
                    isLight
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                  }`}
                >
                  ERP
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectTab('receipts');
                  onCloseMobile();
                }}
                className={`w-full py-2 px-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${getNavItemClass(
                  activeTab === 'receipts'
                )}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 shrink-0 text-emerald-500" />
                  <span className="truncate">Receipts & Parent GRN</span>
                </div>
                <span
                  className={`text-[9px] font-black px-1.5 py-0.5 rounded border font-mono ${
                    isLight
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  A4
                </span>
              </button>
            </div>
          )}

          {/* STEP 04: Team & Clinical Records */}
          {(canSeeMessages || canSeeDocuments) && (
            <div className="space-y-1 pt-1">
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wider px-2 block ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                04. Team & Records
              </span>

              {canSeeMessages && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('messages');
                    onCloseMobile();
                  }}
                  className={`w-full py-2 px-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${getNavItemClass(
                    activeTab === 'messages'
                  )}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MessageSquare className="w-4 h-4 shrink-0 text-sky-500" />
                    <span className="truncate">Clinical Consult Chat</span>
                  </div>
                  <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                </button>
              )}

              {canSeeDocuments && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('documents');
                    onCloseMobile();
                  }}
                  className={`w-full py-2 px-2.5 rounded-xl text-xs flex items-center justify-between transition-all cursor-pointer ${getNavItemClass(
                    activeTab === 'documents'
                  )}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UploadCloud className="w-4 h-4 shrink-0 text-violet-500" />
                    <span className="truncate">Files & Documents Hub</span>
                  </div>
                </button>
              )}
            </div>
          )}

          {/* STEP 05: Capacity & Preferences */}
          <div className={`space-y-2.5 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/60'}`}>
            <span
              className={`text-[10px] font-extrabold uppercase tracking-wider px-2 block ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              05. Capacity & Preferences
            </span>

            <div className={`p-3 rounded-2xl border space-y-2 ${surfaceBg}`}>
              <div className="flex items-center justify-between text-[11px]">
                <span
                  className={`font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
                    isLight ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Roster Capacity</span>
                </span>
                <span className="font-mono tabular-nums font-bold text-cyan-500">{bookedPercent}% Booked</span>
              </div>

              <div className={`w-full h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                <div
                  className="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-cyan-500 to-emerald-500"
                  style={{ width: `${bookedPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-xs">
                <div
                  className={`p-2 rounded-xl border flex items-center justify-between ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950/80 border-slate-800/80'
                  }`}
                >
                  <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Slots</span>
                  <span className="font-mono tabular-nums font-bold">{stats.totalSlots}</span>
                </div>
                <div
                  className={`p-2 rounded-xl border flex items-center justify-between ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950/80 border-slate-800/80'
                  }`}
                >
                  <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Booked</span>
                  <span className="font-mono tabular-nums font-bold text-emerald-600">{stats.bookedSlots}</span>
                </div>
                <div
                  className={`p-2 rounded-xl border flex items-center justify-between ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950/80 border-slate-800/80'
                  }`}
                >
                  <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Available</span>
                  <span className="font-mono tabular-nums font-bold text-cyan-600">{stats.openSlots}</span>
                </div>
                <div
                  className={`p-2 rounded-xl border flex items-center justify-between ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950/80 border-slate-800/80'
                  }`}
                >
                  <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Breaks</span>
                  <span className="font-mono tabular-nums font-bold text-amber-600">{stats.breakSlots}</span>
                </div>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenManageUsers}
                className={`w-full py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors border cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-slate-900/60 hover:bg-slate-800 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Accounts & Credentials</span>
                </div>
                <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>ID Hub</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (onOpenSettingsTab) {
                  onOpenSettingsTab('theme');
                } else if (onOpenEditCurrentTherapist) {
                  onOpenEditCurrentTherapist();
                }
              }}
              className={`w-full py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors border cursor-pointer ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-900/60 hover:bg-slate-800 border-slate-800 text-slate-300'
              }`}
              title="Manage Themes & Appearance in Portal Settings"
            >
              <div className="flex items-center gap-2">
                <Palette className="w-3.5 h-3.5 text-cyan-500" />
                <span>Theme & Appearance</span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-cyan-500">
                <span className="capitalize">
                  {theme === 'clinical-light'
                    ? 'Light'
                    : theme === 'warm-linen'
                    ? 'Warm Linen'
                    : theme === 'obsidian'
                    ? 'Obsidian'
                    : theme}
                </span>
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded font-mono ${
                    isLight ? 'bg-slate-100 text-slate-700 border border-slate-200' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  Settings
                </span>
              </div>
            </button>

            <label
              className={`flex items-center gap-2 p-2 rounded-xl text-xs cursor-pointer border transition-colors ${
                isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950/70 border-slate-800 text-slate-300'
              }`}
            >
              <input
                type="checkbox"
                checked={hideEmptyCells}
                onChange={(e) => onToggleHideEmptyCells(e.target.checked)}
                className="rounded text-cyan-600 focus:ring-cyan-500 w-3.5 h-3.5 cursor-pointer"
              />
              <span className="text-[11px] font-medium">Hide Empty Cells on Print</span>
            </label>

            {isAdmin && (
              <button
                type="button"
                onClick={onExportAllCsv}
                className={`w-full py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border cursor-pointer ${
                  isLight
                    ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
                    : 'bg-emerald-950/40 hover:bg-emerald-900/50 border-emerald-800/40 text-emerald-300'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                <span>Export All Schedules CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* 7. USER PROFILE & SESSION FOOTER (Single Authoritative Sidebar Log Out) */}
        <div
          className={`p-3 border-t flex items-center justify-between gap-2 shrink-0 ${
            isLight ? 'border-slate-200/90 bg-slate-50/80' : 'border-slate-800/90 bg-black/25'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 shadow-sm ${
                isAdmin
                  ? 'bg-gradient-to-br from-indigo-600 to-cyan-600 text-white'
                  : isManagement
                  ? 'bg-gradient-to-br from-amber-600 to-orange-600 text-white'
                  : 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white'
              }`}
            >
              {currentUser.avatarInitials ||
                (currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U')}
            </div>

            <div className="min-w-0">
              <p className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {currentUser.name || currentUser.username}
              </p>
              <div className="flex items-center gap-1 text-[10px] truncate">
                <span
                  className={`font-semibold px-1.5 py-0.5 rounded-md ${
                    isAdmin
                      ? isLight ? 'bg-indigo-100 text-indigo-700' : 'bg-indigo-500/20 text-indigo-300'
                      : isManagement
                      ? isLight ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/20 text-amber-300'
                      : isLight ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {currentUser.title || (isAdmin ? 'Admin' : isManagement ? 'Management' : 'Staff')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {(onOpenSettingsTab || onOpenEditCurrentTherapist) && (
              <button
                type="button"
                onClick={() => {
                  if (onOpenSettingsTab) {
                    onOpenSettingsTab('profile');
                  } else if (onOpenEditCurrentTherapist) {
                    onOpenEditCurrentTherapist();
                  }
                }}
                title="Settings & Profile"
                className={`p-2 rounded-xl transition-colors cursor-pointer border ${
                  isLight
                    ? 'border-slate-300 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                    : 'border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              title="Sign Out Session"
              className={`px-3 py-2 rounded-xl font-black text-xs transition-all cursor-pointer border flex items-center gap-1.5 shadow-sm active:scale-95 ${
                isLight
                  ? 'border-rose-300 bg-rose-600 hover:bg-rose-700 text-white'
                  : 'border-rose-500/40 bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white'
              }`}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
