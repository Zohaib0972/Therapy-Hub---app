import React, { useState, useEffect } from 'react';
import {
  Calendar,
  MapPin,
  FileText,
  MessageSquare,
  Menu,
  Clock,
  Download,
  LogOut,
} from 'lucide-react';
import { ActivePortalTab, PortalTheme, UserAccount } from '../types';

interface MobileBottomNavProps {
  activeTab: ActivePortalTab;
  onSelectTab: (tab: ActivePortalTab) => void;
  onOpenMenu: () => void;
  onLogout?: () => void;
  currentUser: UserAccount;
  theme: PortalTheme;
  waitlistCount?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenMenu,
  onLogout,
  currentUser,
  theme,
}) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.category === 'admin';
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';

  // PWA install prompt state
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) {
      setIsInstalled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    const handleAppInstalled = () => {
      setIsInstallable(false);
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstallable(false);
    }
    setDeferredPrompt(null);
  };

  const inactiveTabClass = isLight
    ? 'text-slate-600 hover:text-slate-900'
    : 'text-slate-400 hover:text-slate-200';

  return (
    <>
      {/* Optional Install Prompt Toast on mobile */}
      {isInstallable && !isInstalled && (
        <div className="fixed bottom-20 left-3 right-3 z-40 lg:hidden no-print animate-bounce-subtle">
          <div className="p-3 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-2xl shadow-2xl border border-emerald-400/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Download className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">Install Therapy Hub App</p>
                <p className="text-[10px] text-emerald-100 truncate">1-Touch install for Mobile Home Screen</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleInstallClick}
                className="px-3 py-1.5 rounded-xl bg-white text-emerald-900 font-black text-xs shadow-md active:scale-95 cursor-pointer"
              >
                Install
              </button>
              <button
                type="button"
                onClick={() => setIsInstallable(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
                title="Dismiss"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className={`fixed bottom-0 left-0 right-0 z-40 lg:hidden no-print border-t transition-colors ${
          isLight
            ? 'bg-white/95 border-slate-200 text-slate-700'
            : 'bg-slate-950/95 border-slate-800/90 text-slate-300'
        } backdrop-blur-xl shadow-2xl pb-[env(safe-area-inset-bottom)]`}
      >
        <div className={`grid ${onLogout ? 'grid-cols-6' : 'grid-cols-5'} h-16 max-w-lg mx-auto px-1 items-center`}>
          {/* Tab 1: Schedules / Rosters */}
          <button
            type="button"
            onClick={() => onSelectTab('schedules')}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all cursor-pointer relative ${
              activeTab === 'schedules'
                ? isLight
                  ? 'text-cyan-700 font-extrabold'
                  : 'text-cyan-400 font-extrabold'
                : inactiveTabClass
            }`}
          >
            <div
              className={`p-1.5 rounded-xl transition-all ${
                activeTab === 'schedules'
                  ? isLight
                    ? 'bg-cyan-100 text-cyan-700'
                    : 'bg-cyan-500/20 text-cyan-400'
                  : 'bg-transparent'
              }`}
            >
              <Calendar className="w-5 h-5" />
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight truncate w-full text-center">
              Roster
            </span>
            {activeTab === 'schedules' && (
              <span className="absolute -top-0.5 w-8 h-1 rounded-full bg-cyan-500" />
            )}
          </button>

          {/* Tab 2: Attendance (GPS + Biometric) */}
          <button
            type="button"
            onClick={() => onSelectTab('attendance')}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all cursor-pointer relative ${
              activeTab === 'attendance'
                ? isLight
                  ? 'text-emerald-700 font-extrabold'
                  : 'text-emerald-400 font-extrabold'
                : inactiveTabClass
            }`}
          >
            <div
              className={`p-1.5 rounded-xl transition-all ${
                activeTab === 'attendance'
                  ? isLight
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-transparent'
              }`}
            >
              <MapPin className="w-5 h-5" />
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight truncate w-full text-center">
              Attendance
            </span>
            {activeTab === 'attendance' && (
              <span className="absolute -top-0.5 w-8 h-1 rounded-full bg-emerald-500" />
            )}
          </button>

          {/* Tab 3: Receipts / ERP (Admin) or Patients (Staff) */}
          <button
            type="button"
            onClick={() => onSelectTab(isAdmin ? 'receipts' : 'patient-attendance')}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all cursor-pointer relative ${
              activeTab === 'receipts' || activeTab === 'erp' || activeTab === 'patient-attendance'
                ? isLight
                  ? 'text-amber-700 font-extrabold'
                  : 'text-amber-400 font-extrabold'
                : inactiveTabClass
            }`}
          >
            <div
              className={`p-1.5 rounded-xl transition-all ${
                activeTab === 'receipts' || activeTab === 'erp' || activeTab === 'patient-attendance'
                  ? isLight
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-amber-500/20 text-amber-400'
                  : 'bg-transparent'
              }`}
            >
              {isAdmin ? <FileText className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight truncate w-full text-center">
              {isAdmin ? 'Receipts' : 'Patients'}
            </span>
            {(activeTab === 'receipts' || activeTab === 'erp' || activeTab === 'patient-attendance') && (
              <span className="absolute -top-0.5 w-8 h-1 rounded-full bg-amber-500" />
            )}
          </button>

          {/* Tab 4: Live Messages / Chat */}
          <button
            type="button"
            onClick={() => onSelectTab('messages')}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all cursor-pointer relative ${
              activeTab === 'messages'
                ? isLight
                  ? 'text-blue-700 font-extrabold'
                  : 'text-blue-400 font-extrabold'
                : inactiveTabClass
            }`}
          >
            <div
              className={`p-1.5 rounded-xl transition-all ${
                activeTab === 'messages'
                  ? isLight
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-blue-500/20 text-blue-400'
                  : 'bg-transparent'
              }`}
            >
              <MessageSquare className="w-5 h-5" />
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight truncate w-full text-center">
              Chat
            </span>
            {activeTab === 'messages' && (
              <span className="absolute -top-0.5 w-8 h-1 rounded-full bg-blue-500" />
            )}
          </button>

          {/* Tab 5: Menu / All Options */}
          <button
            type="button"
            onClick={onOpenMenu}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all cursor-pointer ${inactiveTabClass}`}
          >
            <div
              className={`p-1.5 rounded-xl ${
                isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800/80 text-slate-300'
              }`}
            >
              <Menu className="w-5 h-5" />
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight truncate w-full text-center">
              More
            </span>
          </button>

          {/* Tab 6: Direct Mobile Log Out */}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all cursor-pointer active:scale-95 ${
                isLight ? 'text-rose-700 hover:text-rose-800' : 'text-rose-400 hover:text-rose-300'
              }`}
              title="Log Out of Portal"
            >
              <div
                className={`p-1.5 rounded-xl ${
                  isLight ? 'bg-rose-100 text-rose-700' : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                <LogOut className="w-5 h-5" />
              </div>
              <span
                className={`text-[10px] mt-0.5 tracking-tight truncate w-full text-center font-bold ${
                  isLight ? 'text-rose-700' : 'text-rose-400'
                }`}
              >
                Log Out
              </span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
};
