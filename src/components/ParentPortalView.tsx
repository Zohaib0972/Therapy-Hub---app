import React, { useMemo, useState } from 'react';
import {
  Calendar,
  FileText,
  Bell,
  LogOut,
  KeyRound,
  Printer,
  Download,
  Clock,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  Building2,
  ShieldCheck,
  Eye,
  EyeOff,
  X,
  Phone,
  Sparkles,
  Palette,
  BookOpen,
} from 'lucide-react';
import {
  ClientProfile,
  ClientScheduleSessionItem,
  ClinicAnnouncement,
  DualReceiptRecord,
  PortalTheme,
  UserAccount,
  normalizeBranchId,
} from '../types';
import { normalizeGrn } from '../utils/grnUtils';
import { executeDualReceiptPrint, downloadReceiptHtmlFile } from '../utils/printReceiptUtils';

interface ParentPortalViewProps {
  currentUser: UserAccount;
  clientProfile?: ClientProfile;
  liveSessions: ClientScheduleSessionItem[];
  receipts: DualReceiptRecord[];
  announcements: ClinicAnnouncement[];
  theme: PortalTheme;
  onSelectTheme: (t: PortalTheme) => void;
  onChangePassword: (newPassword: string) => void;
  onLogout: () => void;
  onShowToast: (msg: string) => void;
}

type ParentTab = 'schedule' | 'receipts' | 'notices';

export const ParentPortalView: React.FC<ParentPortalViewProps> = ({
  currentUser,
  clientProfile,
  liveSessions,
  receipts,
  announcements,
  theme,
  onSelectTheme,
  onChangePassword,
  onLogout,
  onShowToast,
}) => {
  const [activeTab, setActiveTab] = useState<ParentTab>('schedule');
  const [dayFilter, setDayFilter] = useState<string>('ALL');
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmPassInput, setConfirmPassInput] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [passError, setPassError] = useState('');

  const myGrn = normalizeGrn(currentUser.grn || currentUser.username);
  const myBranchId = clientProfile?.branch || normalizeBranchId(currentUser.branch);
  const myBranchLabel = myBranchId === 'pechs' ? 'PECHS Branch Campus' : 'Johar Branch (Main Branch)';

  // Strictly enforce privacy: double-filter receipts & announcements by parent's GRN & branch
  const myReceipts = useMemo(() => {
    return (receipts || [])
      .filter((r) => normalizeGrn(r.grn || r.receiptNo) === myGrn)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [receipts, myGrn]);

  const myNotices = useMemo(() => {
    return (announcements || [])
      .filter((a) => a.isActive !== false && (a.branch === 'all' || a.branch === myBranchId))
      .sort((a, b) => {
        if (a.priority === 'urgent' && b.priority !== 'urgent') return -1;
        if (b.priority === 'urgent' && a.priority !== 'urgent') return 1;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [announcements, myBranchId]);

  const filteredSessions = useMemo(() => {
    if (dayFilter === 'ALL') return liveSessions;
    return liveSessions.filter((s) => {
      const lbl = (s.daysLabel || '').toUpperCase();
      return lbl.includes(dayFilter);
    });
  }, [liveSessions, dayFilter]);

  const offCount = useMemo(
    () => liveSessions.filter((s) => s.status === 'OFF / Absent').length,
    [liveSessions]
  );

  const studentDisplayName =
    clientProfile?.studentName || currentUser.studentName || currentUser.name;
  const guardianDisplayName =
    clientProfile?.guardianName || currentUser.guardianName || currentUser.name;

  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  const pageBg = isWarmLinen
    ? 'bg-[#fcfbf7] text-stone-900'
    : isLight
    ? 'bg-[#f8fafc] text-slate-900'
    : isObsidian
    ? 'bg-black text-neutral-100'
    : isEmerald
    ? 'bg-[#030e0b] text-emerald-50'
    : isSapphire
    ? 'bg-[#040817] text-indigo-50'
    : isAmethyst
    ? 'bg-[#0a0512] text-purple-50'
    : isNordic
    ? 'bg-[#0b121c] text-slate-100'
    : 'bg-[#060913] text-slate-100';

  const cardBg = isWarmLinen
    ? 'bg-[#f4f1ea] border-[#e2ddd1]'
    : isLight
    ? 'bg-white border-slate-200 shadow-sm'
    : isObsidian
    ? 'bg-neutral-900/90 border-neutral-800'
    : isEmerald
    ? 'bg-[#08231d]/90 border-[#15463b]'
    : isSapphire
    ? 'bg-[#0a1435]/90 border-indigo-950'
    : isAmethyst
    ? 'bg-[#150b26]/90 border-purple-950'
    : isNordic
    ? 'bg-[#152133]/90 border-slate-700/70'
    : 'bg-slate-900/90 border-slate-800';

  const subCardBg = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/60 border-slate-800/80';

  const handleSubmitPasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    if (currentPassInput.trim() !== currentUser.pass) {
      setPassError('Current password does not match.');
      return;
    }
    if (newPassInput.trim().length < 6) {
      setPassError('New password must be at least 6 characters.');
      return;
    }
    if (newPassInput.trim() !== confirmPassInput.trim()) {
      setPassError('New password and confirmation do not match.');
      return;
    }
    onChangePassword(newPassInput.trim());
    setIsPasswordModalOpen(false);
    setCurrentPassInput('');
    setNewPassInput('');
    setConfirmPassInput('');
  };

  return (
    <div className={`min-h-screen flex flex-col ${pageBg} antialiased selection:bg-cyan-500 selection:text-white pb-20 md:pb-8`}>
      {/* Top Sticky Header */}
      <header className={`sticky top-0 z-30 border-b backdrop-blur-xl ${
        isLight ? 'bg-white/90 border-slate-200' : 'bg-slate-950/85 border-slate-800/80'
      }`}>
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-1.5 rounded-xl bg-white border border-slate-200 shadow-xs shrink-0">
              <img
                src="/therapy-hub-logo.jpg"
                alt="Therapy Hub"
                className="h-9 sm:h-10 w-auto object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm sm:text-base font-black tracking-tight truncate">
                  Parent Portal
                </h1>
                <span className="px-2 py-0.5 rounded-lg text-[11px] font-mono font-black bg-cyan-500/20 text-cyan-400 border border-cyan-500/40">
                  GRN: {myGrn}
                </span>
              </div>
              <p className={`text-[11px] truncate ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {studentDisplayName} • {myBranchLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTheme(isLight ? 'executive' : 'clinical-light')}
              className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
              }`}
              title="Toggle Light / Dark Theme"
            >
              <Palette className="w-4 h-4 text-cyan-400" />
            </button>

            <button
              type="button"
              onClick={() => {
                setPassError('');
                setIsPasswordModalOpen(true);
              }}
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
              title="Change your Parent Portal password"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Change Password</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-5 space-y-5">
        {/* Welcome & Child Profile Banner */}
        <div className={`rounded-3xl border p-4 sm:p-5 ${cardBg}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                  isLight ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                }`}>
                  <ShieldCheck className="w-3 h-3" /> Verified Family Account
                </span>
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                  isLight ? 'bg-indigo-50 text-indigo-800 border-indigo-200' : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                }`}>
                  <Building2 className="w-3 h-3" /> {myBranchLabel}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                {studentDisplayName}
              </h2>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Guardian: <strong className={isLight ? 'text-slate-900' : 'text-slate-200'}>{guardianDisplayName}</strong>
                {clientProfile?.phone || currentUser.parentPhone ? (
                  <>
                    {' '}• <Phone className={`w-3 h-3 inline ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`} />{' '}
                    <span className="font-mono">{clientProfile?.phone || currentUser.parentPhone}</span>
                  </>
                ) : null}
              </p>
            </div>

            {/* 3 Mini Metric Chips */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0 tabular-nums">
              <div className={`px-3 py-2 rounded-2xl border text-center ${subCardBg}`}>
                <div className={`text-lg font-black font-mono ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>{liveSessions.length}</div>
                <div className={`text-[10px] font-bold uppercase ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Sessions</div>
              </div>
              <div className={`px-3 py-2 rounded-2xl border text-center ${subCardBg}`}>
                <div className={`text-lg font-black font-mono ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>{myReceipts.length}</div>
                <div className={`text-[10px] font-bold uppercase ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Receipts</div>
              </div>
              <div className={`px-3 py-2 rounded-2xl border text-center ${subCardBg}`}>
                <div className={`text-lg font-black font-mono ${
                  offCount > 0
                    ? isLight ? 'text-rose-700' : 'text-rose-400'
                    : isLight ? 'text-amber-700' : 'text-amber-400'
                }`}>
                  {offCount > 0 ? offCount : myNotices.length}
                </div>
                <div className={`text-[10px] font-bold uppercase ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {offCount > 0 ? 'OFF Alerts' : 'Notices'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop & Tablet Tabs */}
        <div className={`p-1.5 rounded-2xl border flex items-center gap-1.5 ${cardBg}`}>
          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'schedule'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                : isLight
                ? 'text-slate-600 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>My Schedule ({liveSessions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('receipts')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'receipts'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                : isLight
                ? 'text-slate-600 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Fee & Receipts ({myReceipts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notices')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer relative ${
              activeTab === 'notices'
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md'
                : isLight
                ? 'text-slate-600 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>Quick Notices ({myNotices.length})</span>
          </button>
        </div>

        {/* TAB 1: MY THERAPY SCHEDULE */}
        {activeTab === 'schedule' && (
          <div className="space-y-4">
            {/* Day Filter Bar */}
            <div className={`p-3 rounded-2xl border flex items-center gap-1.5 overflow-x-auto ${cardBg}`}>
              <span className={`text-[10px] font-bold uppercase px-2 shrink-0 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Filter Day:</span>
              {['ALL', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDayFilter(d)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                    dayFilter === d
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : isLight
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {d === 'ALL' ? 'All Days' : d}
                </button>
              ))}
            </div>

            {offCount > 0 && (
              <div className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs ${
                isLight ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}>
                <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-rose-600' : 'text-rose-400'}`} />
                <div>
                  <strong className={`font-black ${isLight ? 'text-rose-800' : 'text-rose-300'}`}>Schedule Status Alert:</strong>{' '}
                  {offCount} session{offCount > 1 ? 's are' : ' is'} currently marked as <strong>OFF / Absent</strong> by the center administration. Check card details below.
                </div>
              </div>
            )}

            {filteredSessions.length === 0 ? (
              <div className={`rounded-3xl border p-10 text-center ${cardBg}`}>
                <Calendar className="w-10 h-10 mx-auto mb-2 text-slate-500 opacity-50" />
                <p className="text-sm font-bold">No therapy sessions match this filter</p>
                <p className={`text-xs mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Updated sessions linked to GRN {myGrn} appear here automatically as soon as your receipt or slot is published.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredSessions.map((session) => {
                  const isOff = session.status === 'OFF / Absent';
                  return (
                    <div
                      key={session.id}
                      className={`rounded-3xl border p-4 space-y-3 transition-all ${cardBg} ${
                        isOff ? 'ring-1 ring-rose-500/50' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                            isLight ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                          }`}>
                            {session.daysLabel}
                          </span>
                          <h3 className="text-sm font-black mt-1.5">{session.sessionType}</h3>
                        </div>
                        <span
                          className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border shrink-0 flex items-center gap-1 ${
                            isOff
                              ? isLight
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              : isLight
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          }`}
                        >
                          {isOff ? (
                            <>
                              <AlertTriangle className="w-3 h-3" />
                              <span>OFF / Absent</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Scheduled</span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className={`p-3 rounded-2xl border space-y-1.5 text-xs ${subCardBg}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`flex items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            <Clock className={`w-3.5 h-3.5 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`} /> Timing:
                          </span>
                          <span className={`font-mono font-bold ${isLight ? 'text-cyan-800' : 'text-cyan-300'}`}>{session.timing}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`flex items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            <UserCheck className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} /> Therapist:
                          </span>
                          <span className="font-bold">{session.therapistName}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`flex items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            <Building2 className={`w-3.5 h-3.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} /> Campus:
                          </span>
                          <span className="font-semibold text-[11px]">{session.branch}</span>
                        </div>
                      </div>

                      {isOff && (
                        <div className={`p-2.5 rounded-xl border text-[11px] ${
                          isLight ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                        }`}>
                          <strong>Notice:</strong> {session.offReason || 'Session marked off'}{' '}
                          {session.offDate ? `(${session.offDate})` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FEE & RECEIPT HISTORY */}
        {activeTab === 'receipts' && (
          <div className="space-y-4">
            {myReceipts.length === 0 ? (
              <div className={`rounded-3xl border p-10 text-center ${cardBg}`}>
                <FileText className="w-10 h-10 mx-auto mb-2 text-slate-500 opacity-50" />
                <p className="text-sm font-bold">No fee receipts recorded under GRN {myGrn}</p>
              </div>
            ) : (
              myReceipts.map((r) => (
                <div key={r.id} className={`rounded-3xl border p-4 sm:p-5 space-y-4 ${cardBg}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/40 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-black text-sm text-cyan-400">
                          {normalizeGrn(r.grn || r.receiptNo)}
                        </span>
                        <span className="text-xs text-slate-400">• {r.date}</span>
                        {r.billingMonth && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                            {r.billingMonth}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-black mt-1">{r.description}</h3>
                      <p className="text-xs text-slate-400">
                        Paid: <strong className="text-emerald-400 font-mono">{r.amountPaid}</strong> via {r.paymentMode}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          executeDualReceiptPrint(r, {
                            mode: 'client',
                            onSuccess: () => onShowToast('Opening Client Receipt Print View...'),
                            onError: () => downloadReceiptHtmlFile(r, 'client'),
                          });
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print Client Copy</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          downloadReceiptHtmlFile(r, 'client');
                          onShowToast(`Downloaded receipt ${normalizeGrn(r.grn || r.receiptNo)} (.html)`);
                        }}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                          isLight
                            ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Download Slip</span>
                      </button>
                    </div>
                  </div>

                  {/* Embedded Timetable Snapshot on Receipt */}
                  {r.sessionTimetable?.length > 0 && (
                    <div className={`rounded-2xl border overflow-hidden ${subCardBg}`}>
                      <div className="px-3 py-2 text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-800/40">
                        Receipt Session Plan
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800/40">
                            <tr>
                              <th className="py-2 px-3">Session</th>
                              <th className="py-2 px-3">Therapist</th>
                              <th className="py-2 px-3">Days</th>
                              <th className="py-2 px-3">Timings</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/30">
                            {r.sessionTimetable.map((row) => (
                              <tr key={row.id}>
                                <td className="py-2 px-3 font-bold">{row.sessionType}</td>
                                <td className="py-2 px-3">{row.therapistName}</td>
                                <td className="py-2 px-3 uppercase font-semibold">{row.scheduledDays}</td>
                                <td className="py-2 px-3 font-mono text-cyan-400">{row.timings}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: ANNOUNCEMENTS / QUICK NOTICE */}
        {activeTab === 'notices' && (
          <div className="space-y-3.5">
            {myNotices.length === 0 ? (
              <div className={`rounded-3xl border p-10 text-center ${cardBg}`}>
                <Bell className="w-10 h-10 mx-auto mb-2 text-slate-500 opacity-50" />
                <p className="text-sm font-bold">No new center announcements</p>
                <p className="text-xs text-slate-400 mt-1">
                  Holiday alerts and center timing notices appear here automatically.
                </p>
              </div>
            ) : (
              myNotices.map((notice) => (
                <div
                  key={notice.id}
                  className={`rounded-3xl border p-4 sm:p-5 space-y-2 ${cardBg} ${
                    notice.priority === 'urgent' ? 'ring-1 ring-amber-500/50' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                          notice.priority === 'urgent'
                            ? isLight
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            : isLight
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {notice.category}
                      </span>
                      <span className={`text-[10px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {notice.branch === 'all' ? 'All Campuses' : notice.branch === 'johar' ? 'Johar Main' : 'PECHS Campus'}
                      </span>
                    </div>
                    <span className={`text-[10px] font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {new Date(notice.createdAt).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-black flex items-center gap-1.5">
                    {notice.priority === 'urgent' && <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />}
                    <span>{notice.title}</span>
                  </h3>
                  <p className={`text-xs leading-relaxed whitespace-pre-line ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    {notice.message}
                  </p>
                  <div className="text-[10px] text-slate-500 pt-1">
                    Posted by {notice.createdBy} (Read-Only Center Notice)
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Strict Data Privacy Footer */}
        <div className={`p-3 rounded-2xl border text-[11px] flex items-center justify-center gap-2 text-center ${subCardBg} ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>
            Strict GRN Privacy Active: Account <strong className={`font-mono ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>{myGrn}</strong> can only view records associated with your own General Registration Number.
          </span>
        </div>
      </main>

      {/* Mobile Sticky Bottom Navigation */}
      <nav className={`fixed bottom-0 left-0 right-0 z-30 md:hidden border-t backdrop-blur-lg flex items-center justify-around py-2 px-3 ${
        isLight ? 'bg-white/95 border-slate-200' : 'bg-slate-950/95 border-slate-800'
      }`}>
        <button
          type="button"
          onClick={() => setActiveTab('schedule')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-bold ${
            activeTab === 'schedule'
              ? isLight ? 'text-cyan-700 bg-cyan-50' : 'text-cyan-400 bg-cyan-500/10'
              : isLight ? 'text-slate-600' : 'text-slate-400'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Schedule</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('receipts')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-bold ${
            activeTab === 'receipts'
              ? isLight ? 'text-emerald-700 bg-emerald-50' : 'text-emerald-400 bg-emerald-500/10'
              : isLight ? 'text-slate-600' : 'text-slate-400'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Receipts</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('notices')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-bold ${
            activeTab === 'notices'
              ? isLight ? 'text-amber-700 bg-amber-50' : 'text-amber-400 bg-amber-500/10'
              : isLight ? 'text-slate-600' : 'text-slate-400'
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>Notices</span>
        </button>
      </nav>

      {/* Parent Password Change Modal */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-sm rounded-3xl border p-6 shadow-2xl space-y-4 ${cardBg}`}>
            <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-black">Change Portal Password</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                className={`p-1.5 rounded-xl cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPasswordChange} className="space-y-3 text-xs">
              <div>
                <label className={`font-bold block mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>GRN User ID</label>
                <input
                  type="text"
                  readOnly
                  value={myGrn}
                  className={`w-full p-2.5 rounded-xl border font-mono font-bold opacity-80 ${subCardBg}`}
                />
              </div>

              <div>
                <label className={`font-bold block mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassInput}
                  onChange={(e) => setCurrentPassInput(e.target.value)}
                  placeholder="Enter current password"
                  className={`w-full p-2.5 rounded-xl border focus:outline-none focus:border-cyan-500 ${subCardBg}`}
                />
              </div>

              <div>
                <label className={`font-bold block mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>New Password (min 6 chars)</label>
                <div className="relative">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    value={newPassInput}
                    onChange={(e) => setNewPassInput(e.target.value)}
                    placeholder="Enter new password"
                    className={`w-full p-2.5 pr-9 rounded-xl border focus:outline-none focus:border-cyan-500 ${subCardBg}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    className={`absolute right-2.5 top-2.5 cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'}`}
                  >
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className={`font-bold block mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>Confirm New Password</label>
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  value={confirmPassInput}
                  onChange={(e) => setConfirmPassInput(e.target.value)}
                  placeholder="Re-enter new password"
                  className={`w-full p-2.5 rounded-xl border focus:outline-none focus:border-cyan-500 ${subCardBg}`}
                />
              </div>

              {passError && (
                <div className={`p-2.5 rounded-xl border font-semibold text-center ${
                  isLight ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                }`}>
                  {passError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className={`px-4 py-2 rounded-xl font-bold cursor-pointer border ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-black bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white cursor-pointer"
                >
                  Save Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
