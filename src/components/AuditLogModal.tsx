import React, { useState, useMemo } from 'react';
import {
  X,
  History,
  Search,
  Filter,
  User,
  Calendar,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Trash2,
  PlusCircle,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import { AuditLogEntry, PortalTheme } from '../types';

interface AuditLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  auditLogs: AuditLogEntry[];
  theme: PortalTheme;
  currentUserName: string;
  onRefreshSync?: () => void;
}

export function AuditLogModal({
  isOpen,
  onClose,
  auditLogs,
  theme,
  currentUserName,
  onRefreshSync,
}: AuditLogModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [userFilter, setUserFilter] = useState<string>('ALL');

  const isLight = theme === 'clinical-light' || theme === 'warm-linen';

  // Extract unique users
  const uniqueUsers = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((l) => {
      if (l.userName) set.add(l.userName);
    });
    return Array.from(set);
  }, [auditLogs]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const matchSearch =
        searchQuery === '' ||
        (log.userName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (log.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (log.details || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        ((log.entityName || '').toLowerCase().includes(searchQuery.toLowerCase()));

      const matchAction =
        actionFilter === 'ALL' ||
        (actionFilter === 'PATIENT' &&
          (log.actionType === 'PATIENT_STATUS' ||
            log.actionType === 'PATIENT_ADDED' ||
            log.actionType === 'PATIENT_REMOVED')) ||
        (actionFilter === 'SCHEDULE' &&
          (log.actionType === 'SCHEDULE_CHANGE' || log.actionType === 'TIMING_CHANGE')) ||
        log.actionType === actionFilter;

      const matchUser = userFilter === 'ALL' || log.userName === userFilter;

      return matchSearch && matchAction && matchUser;
    });
  }, [auditLogs, searchQuery, actionFilter, userFilter]);

  if (!isOpen) return null;

  const getActionBadge = (type: AuditLogEntry['actionType']) => {
    switch (type) {
      case 'PATIENT_STATUS':
        return (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
          }`}>
            <CheckCircle2 className="w-3 h-3" /> Attendance Mark
          </span>
        );
      case 'PATIENT_ADDED':
        return (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLight ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
          }`}>
            <PlusCircle className="w-3 h-3" /> Patient Added
          </span>
        );
      case 'PATIENT_REMOVED':
        return (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLight ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          }`}>
            <Trash2 className="w-3 h-3" /> Patient Removed
          </span>
        );
      case 'SCHEDULE_CHANGE':
        return (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLight ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
          }`}>
            <Calendar className="w-3 h-3" /> Schedule Slot
          </span>
        );
      case 'TIMING_CHANGE':
        return (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLight ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          }`}>
            <Clock className="w-3 h-3" /> Timing Customization
          </span>
        );
      default:
        return (
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
            isLight ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-purple-500/15 text-purple-300 border-purple-500/30'
          }`}>
            <ShieldCheck className="w-3 h-3" /> System Update
          </span>
        );
    }
  };

  const handleExportCSV = () => {
    const headers = ['Timestamp', 'User Name', 'Role', 'Department', 'Action Type', 'Title', 'Details'];
    const rows = filteredLogs.map((log) => [
      `"${(log.formattedTime || log.timestamp || '').replace(/"/g, '""')}"`,
      `"${(log.userName || '').replace(/"/g, '""')}"`,
      `"${(log.userRole || '').replace(/"/g, '""')}"`,
      `"${(log.userDept || 'N/A').replace(/"/g, '""')}"`,
      `"${(log.actionType || '').replace(/"/g, '""')}"`,
      `"${(log.title || '').replace(/"/g, '""')}"`,
      `"${(log.details || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `TherapyHub_Audit_Trail_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
      <div
        className={`relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden ${
          isLight
            ? 'bg-slate-50 border-slate-300 text-slate-900 shadow-slate-400/30'
            : 'bg-slate-900 border-slate-700/80 text-white shadow-black/60'
        }`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between px-6 py-4 border-b ${
          isLight
            ? 'bg-white border-slate-200'
            : 'border-slate-700/50 bg-gradient-to-r from-blue-950/60 via-slate-900 to-indigo-950/60'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shadow-inner ${
              isLight ? 'bg-cyan-50 border-cyan-200 text-cyan-700' : 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
            }`}>
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className={`text-lg font-black tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Clinical Audit Trail & Change Attribution
                </h2>
                <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border font-mono ${
                  isLight ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30'
                }`}>
                  Cloud Live
                </span>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                Tracking every modification: Who changed what, when, from web or mobile.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onRefreshSync && (
              <button
                type="button"
                onClick={onRefreshSync}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  isLight ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
                title="Refresh Cloud Sync"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters and Controls */}
        <div
          className={`p-4 border-b gap-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between ${
            isLight ? 'bg-white border-slate-200' : 'bg-slate-900/90 border-slate-800'
          }`}
        >
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by user, patient, action details..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs font-medium border focus:outline-none focus:ring-2 focus:ring-cyan-500 ${
                isLight ? 'bg-slate-100 border-slate-300 text-slate-900' : 'bg-slate-800/80 border-slate-700 text-white'
              }`}
            />
          </div>

          {/* Action Filter */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border focus:outline-none ${
                isLight ? 'bg-slate-100 border-slate-300 text-slate-900' : 'bg-slate-800 border-slate-700 text-white'
              }`}
            >
              <option value="ALL">All Action Types</option>
              <option value="PATIENT">All Patient Actions</option>
              <option value="PATIENT_STATUS">Attendance Marks</option>
              <option value="PATIENT_ADDED">Patient Added</option>
              <option value="PATIENT_REMOVED">Patient Removed</option>
              <option value="SCHEDULE">Schedule & Timing</option>
            </select>

            {/* User Filter */}
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border focus:outline-none ${
                isLight ? 'bg-slate-100 border-slate-300 text-slate-900' : 'bg-slate-800 border-slate-700 text-white'
              }`}
            >
              <option value="ALL">All Users ({uniqueUsers.length})</option>
              {uniqueUsers.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-600 to-blue-600 text-white hover:from-cyan-500 hover:to-blue-500 shadow-sm shrink-0"
              title="Download Audit Log CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Log Entries List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 max-h-[58vh]">
          {filteredLogs.length === 0 ? (
            <div className="text-center py-12">
              <History className="w-12 h-12 mx-auto text-slate-500/50 mb-2" />
              <p className="text-sm font-bold text-slate-400">No activity matching your search</p>
              <p className="text-xs text-slate-500 mt-1">Changes made by any admin or staff will appear here instantly.</p>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const isCurrentUser = log.userName === currentUserName;
              return (
                <div
                  key={log.id}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    isLight
                      ? 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
                      : 'bg-slate-800/60 border-slate-700/60 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                    <div className="flex items-start gap-3">
                      {/* Avatar initial */}
                      <div
                        className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 border ${
                          isCurrentUser
                            ? isLight
                              ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                              : 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40'
                            : isLight
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
                        }`}
                      >
                        {typeof log.userName === 'string' && log.userName.trim()
                          ? log.userName.trim().charAt(0).toUpperCase()
                          : 'U'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`font-bold text-xs ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            {log.userName}
                          </span>
                          {isCurrentUser && (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                              isLight ? 'bg-cyan-50 text-cyan-800 border border-cyan-200' : 'bg-cyan-500/20 text-cyan-300'
                            }`}>
                              You
                            </span>
                          )}
                          <span className={`text-[11px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            ({log.userRole === 'admin' ? 'Admin' : 'Staff'} • {log.userDept || 'Clinical'})
                          </span>
                          {getActionBadge(log.actionType)}
                        </div>
                        <p className={`text-xs font-semibold mt-1 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                          {log.title}
                        </p>
                        <p className={`text-xs mt-0.5 leading-relaxed font-mono ${isLight ? 'text-slate-600' : 'text-slate-300/80'}`}>
                          {log.details}
                        </p>
                      </div>
                    </div>

                    {/* Timestamp */}
                    <div className="text-right shrink-0">
                      <div className={`text-[11px] font-mono font-bold flex items-center gap-1 sm:justify-end ${
                        isLight ? 'text-cyan-700' : 'text-cyan-300'
                      }`}>
                        <Clock className={`w-3 h-3 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                        <span>{log.formattedTime || new Date(log.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {new Date(log.timestamp).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Summary */}
        <div
          className={`px-6 py-3 border-t flex items-center justify-between text-xs font-medium ${
            isLight ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-950/80 border-slate-800 text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isLight ? 'bg-emerald-600' : 'bg-emerald-400'}`}></span>
            <span className="tabular-nums">
              Showing {filteredLogs.length} of {auditLogs.length} total logged events
            </span>
          </div>
          <div className={`text-[11px] font-mono ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
            Active Account: <strong className={isLight ? 'text-slate-900' : 'text-white'}>{currentUserName}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
