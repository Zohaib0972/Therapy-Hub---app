import React, { useEffect, useState } from 'react';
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenMenu,
  onLogout,
  currentUser,
  theme,
  waitlistCount = 0,
}) => {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  const isLight = theme === 'clinical-light' || theme === 'warm-linen';

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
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
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const navItems: Array<{
    key: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tab?: ActivePortalTab;
    action?: () => void;
    badge?: number;
  }> = [
    {
      key: 'schedule',
      label: 'Schedule',
      icon: Calendar,
      tab: 'schedule' as ActivePortalTab,
    },
    {
      key: 'attendance',
      label: 'Check-In',
      icon: MapPin,
      tab: 'attendance' as ActivePortalTab,
    },
    {
      key: 'messages',
      label: 'Chats',
      icon: MessageSquare,
      tab: 'messages' as ActivePortalTab,
      badge: waitlistCount > 0 ? waitlistCount : undefined,
    },
    {
      key: 'receipts',
      label: 'Billing',
      icon: FileText,
      tab: 'receipts' as ActivePortalTab,
    },
    {
      key: 'menu',
      label: 'More',
      icon: Menu,
      action: onOpenMenu,
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className={`md:hidden fixed bottom-0 inset-x-0 z-40 border-t backdrop-blur-md transition-colors ${
        isLight
          ? 'bg-white/95 border-slate-200 text-slate-700'
          : 'bg-slate-950/95 border-slate-800 text-slate-200'
      }`}
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="mx-auto flex max-w-screen-sm items-stretch justify-between px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.tab ? activeTab === item.tab : false;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (item.action) {
                  item.action();
                } else if (item.tab) {
                  onSelectTab(item.tab);
                }
              }}
              className={`relative flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold leading-tight transition-colors ${
                isActive
                  ? isLight
                    ? 'text-cyan-700'
                    : 'text-cyan-400'
                  : isLight
                  ? 'text-slate-500 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="relative flex items-center justify-center">
                <Icon className="h-5 w-5 shrink-0" />
                {item.badge !== undefined && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center">{item.label}</span>
              {isActive && (
                <span
                  className={`absolute top-0 h-0.5 w-8 rounded-full ${
                    isLight ? 'bg-cyan-700' : 'bg-cyan-400'
                  }`}
                />
              )}
            </button>
          );
        })}

        {deferredPrompt && !isInstalled && (
          <button
            type="button"
            onClick={handleInstallClick}
            aria-label="Install App"
            className="flex min-h-[56px] min-w-[48px] flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 text-[10px] font-semibold text-emerald-500"
          >
            <Download className="h-5 w-5 shrink-0" />
            <span className="truncate">App</span>
          </button>
        )}

        {onLogout && currentUser?.role && (
          <button
            type="button"
            onClick={onLogout}
            aria-label="Logout"
            className="flex min-h-[56px] min-w-[44px] flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 text-[10px] font-semibold text-rose-500"
          >
            <LogOut className="h-5 w-5 shrink-0" />
            <span className="truncate">Exit</span>
          </button>
        )}
      </div>
    </nav>
  );
};

export { Clock };
