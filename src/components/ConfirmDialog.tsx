import React from 'react';
import { AlertTriangle, Trash2, RotateCcw, X, Info } from 'lucide-react';

export interface ConfirmDialogState {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
  onConfirm: () => void;
}

interface ConfirmDialogProps {
  state: ConfirmDialogState;
  onClose: () => void;
  theme?: string;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ state, onClose, theme }) => {
  if (!state.isOpen) return null;

  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isDanger = state.variant === 'danger' || !state.variant;
  const isWarning = state.variant === 'warning';

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 z-[80] animate-in fade-in no-print">
      <div className={`border rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4 relative ${
        isLight
          ? 'bg-white border-slate-300 text-slate-900 shadow-slate-900/20'
          : 'bg-slate-900 border-slate-700/80 text-white'
      }`}>
        <button
          type="button"
          onClick={onClose}
          className={`absolute right-4 top-4 p-1 rounded-lg transition-colors cursor-pointer ${
            isLight
              ? 'text-slate-400 hover:text-slate-800 hover:bg-slate-100'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-3.5">
          <div
            className={`p-3 rounded-2xl shrink-0 ${
              isDanger
                ? isLight
                  ? 'bg-rose-100 text-rose-700 border border-rose-200'
                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                : isWarning
                ? isLight
                  ? 'bg-amber-100 text-amber-700 border border-amber-200'
                  : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                : isLight
                ? 'bg-cyan-100 text-cyan-700 border border-cyan-200'
                : 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
            }`}
          >
            {isDanger ? (
              <Trash2 className="w-6 h-6" />
            ) : isWarning ? (
              <RotateCcw className="w-6 h-6" />
            ) : (
              <Info className="w-6 h-6" />
            )}
          </div>
          <div className="space-y-1 pr-6">
            <h3 className={`font-bold text-base leading-snug ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {state.title}
            </h3>
            <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              {state.message}
            </p>
          </div>
        </div>

        <div className={`flex items-center justify-end gap-2.5 pt-3 border-t ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
              isLight
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-transparent'
            }`}
          >
            {state.cancelLabel || 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              state.onConfirm();
              onClose();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-lg cursor-pointer ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-950/50'
                : isWarning
                ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-950/50'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-950/50'
            }`}
          >
            {state.confirmLabel || 'Confirm Action'}
          </button>
        </div>
      </div>
    </div>
  );
};
