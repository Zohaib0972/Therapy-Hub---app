import React, { useState, useEffect } from 'react';
import { Clock, AlertTriangle, ShieldCheck, X, Check } from 'lucide-react';
import { AttendanceLog } from '../types';

interface AttendanceCorrectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: AttendanceLog | null;
  onSubmitRequest: (logId: string, requestedTime: string, reason: string) => void;
  theme?: string;
}

const getDefaultArrivalTime = (targetLog: AttendanceLog | null): string => {
  if (!targetLog) return '';
  const shiftParts = (targetLog.shiftTiming || '').split('-');
  if (shiftParts.length > 0 && shiftParts[0].trim()) {
    return shiftParts[0].trim();
  }
  return targetLog.time || '';
};

export const AttendanceCorrectionModal: React.FC<AttendanceCorrectionModalProps> = ({
  isOpen,
  onClose,
  log,
  onSubmitRequest,
  theme,
}) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const [requestedTime, setRequestedTime] = useState<string>(() => getDefaultArrivalTime(log));
  const [reason, setReason] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen && log) {
      setRequestedTime(getDefaultArrivalTime(log));
      setReason('');
      setErrorMsg('');
    }
  }, [isOpen, log]);

  if (!isOpen || !log) return null;

  const quickReasons = [
    'Arrived on time, was attending urgent patient evaluation immediately.',
    'Device was charging / connection delay upon entering clinic.',
    'Attended morning clinical handover before opening portal.',
    'Mobile GPS signal acquired late after entering basement room.',
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!requestedTime.trim()) {
      setErrorMsg('Please specify your actual arrival time at the clinic.');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('Please provide a brief reason or explanation for Admin Zohaib.');
      return;
    }

    onSubmitRequest(log.id, requestedTime.trim(), reason.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className={`border rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 ${
        isLight
          ? 'bg-white border-slate-300 text-slate-900 shadow-slate-900/10'
          : 'bg-slate-900 border-slate-700/80 text-white'
      }`}>
        {/* Modal Header */}
        <div className={`flex items-start justify-between border-b pb-3 ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl border ${
              isLight
                ? 'bg-amber-100 text-amber-800 border-amber-300'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
            }`}>
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`font-extrabold text-sm sm:text-base ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}>
                Request Attendance Correction
              </h3>
              <p className={`text-[11px] ${
                isLight ? 'text-slate-600' : 'text-slate-400'
              }`}>
                Submit time adjustment request to Lead Admin (Zohaib Anwar)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded-lg transition-colors cursor-pointer ${
              isLight ? 'text-slate-400 hover:text-slate-800 hover:bg-slate-100' : 'text-slate-400 hover:text-white'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Attendance Record Summary */}
        <div className={`p-3.5 rounded-xl border space-y-2 text-xs ${
          isLight
            ? 'bg-slate-50 border-slate-200 text-slate-700'
            : 'bg-slate-950/80 border-slate-800 text-slate-300'
        }`}>
          <div className="flex items-center justify-between">
            <span className={`font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Date:</span>
            <span className={`font-mono ${isLight ? 'text-slate-900 font-bold' : 'text-white'}`}>{log.date}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className={`font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Recorded Check-In Time:</span>
            <span className="font-mono text-rose-600 font-bold flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {log.time} ({log.status})
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className={`font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Scheduled Shift:</span>
            <span className={`font-mono font-semibold ${isLight ? 'text-cyan-800' : 'text-cyan-300'}`}>{log.shiftTiming}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Actual Arrival Time */}
          <div>
            <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
              Actual Arrival Time at Clinic <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={requestedTime}
              onChange={(e) => setRequestedTime(e.target.value)}
              placeholder="e.g. 09:00 AM or 12:30 PM"
              required
              className={`w-full rounded-xl p-2.5 text-xs font-mono border focus:outline-none focus:border-cyan-500 ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500'
              }`}
            />
            <p className={`text-[10px] mt-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Enter the exact time you physically arrived at Therapy Hub PECHS.
            </p>
          </div>

          {/* Quick Reasons */}
          <div>
            <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
              Reason / Explanation for Admin Zohaib <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe why check-in was marked after arrival (e.g. attended emergency session)..."
              rows={3}
              required
              className={`w-full rounded-xl p-2.5 text-xs border focus:outline-none focus:border-cyan-500 ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500'
              }`}
            />

            <div className="mt-2 space-y-1">
              <span className={`text-[10px] font-semibold block ${isLight ? 'text-slate-600' : 'text-slate-500'}`}>Quick templates:</span>
              <div className="flex flex-wrap gap-1">
                {quickReasons.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`text-[10px] px-2 py-0.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                        : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Admin Routing Notice */}
          <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
            isLight
              ? 'bg-cyan-50 border-cyan-200 text-cyan-950'
              : 'bg-cyan-950/20 border-cyan-500/30 text-cyan-300'
          }`}>
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-cyan-600" />
            <div className="text-[11px] leading-relaxed">
              This request will be routed directly to <strong>Zohaib Anwar (Lead Admin)</strong>. Once approved, your attendance log will be updated to <strong>On-Time</strong>.
            </div>
          </div>

          {/* Action Buttons */}
          <div className={`flex items-center justify-end gap-2 pt-2 border-t ${
            isLight ? 'border-slate-200' : 'border-slate-800'
          }`}>
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors border ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-transparent'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-950/60 cursor-pointer transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Submit Request to Admin</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
