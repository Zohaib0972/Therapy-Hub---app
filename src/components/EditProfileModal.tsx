import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Shield,
  KeyRound,
  Eye,
  EyeOff,
  Building2,
  Clock,
  Phone,
  Mail,
  CheckCircle2,
  Sparkles,
  Save,
  RefreshCw,
  Sliders,
  Palette,
  Sun,
  Moon,
  Leaf,
  Gem,
  Check,
  Zap,
  Search,
  Copy,
  Plus,
  Trash2,
  ShieldCheck,
  UserPlus,
  ExternalLink,
  Lock,
  Compass,
  Fingerprint,
} from 'lucide-react';
import { UserAccount, TherapistSchedule, PortalTheme } from '../types';
import {
  isBiometricRegistered,
  registerBiometric,
  removeBiometric,
} from '../utils/biometricUtils';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserAccount | null;
  currentUser?: UserAccount;
  schedule?: TherapistSchedule;
  existingUsers: Record<string, UserAccount>;
  onSave: (
    oldUsername: string,
    updatedUser: UserAccount,
    scheduleUpdates?: {
      title: string;
      department: string;
      shift: string;
      branch: string;
    }
  ) => void;
  theme?: PortalTheme;
  onSelectTheme?: (newTheme: PortalTheme) => void;
  initialTab?: 'profile' | 'theme' | 'shifts' | 'security' | 'accounts';
  onOpenManageUsers?: () => void;
  onUpdatePassword?: (username: string, newPass: string) => void;
  onDeleteUser?: (userId: string) => void;
  onAddUser?: (user: UserAccount) => void;
}

const DEPARTMENTS = [
  'Management & Coordination',
  'Clinical Administration',
  'Front Desk & Reception',
  'Operations & Accounts',
  'Occupational Therapy (OT)',
  'Speech & Language Therapy (SLT)',
  'Physiotherapy & Physical Rehab (PT)',
  'Behavioral Therapy / ABA',
  'Clinical Psychology & Psychotherapy',
  'Sensory Integration Therapy',
  'Pediatric Early Intervention',
  'Special Education',
];

const SHIFT_PRESETS = [
  { label: '12:30 PM TO 06:00 PM', start: '12:30', end: '18:00' },
  { label: '09:00 AM TO 05:00 PM', start: '09:00', end: '17:00' },
  { label: '10:00 AM TO 04:00 PM', start: '10:00', end: '16:00' },
  { label: '01:00 PM TO 07:00 PM', start: '13:00', end: '19:00' },
  { label: '02:00 PM TO 08:00 PM', start: '14:00', end: '20:00' },
];

interface ThemeOption {
  id: PortalTheme;
  name: string;
  badge: string;
  type: 'Light Mode' | 'Dark Mode';
  description: string;
  icon: React.ElementType;
  colors: {
    bg: string;
    card: string;
    accent: string;
    border: string;
    text: string;
  };
}

const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'clinical-light',
    name: 'Hospital Pure Light',
    badge: 'Clinical EHR White',
    type: 'Light Mode',
    description: 'Crisp clinical pure white canvas, high-contrast deep slate headings & medical cyan accents. Optimized for bright hospital daylight.',
    icon: Sun,
    colors: {
      bg: 'bg-white',
      card: 'bg-slate-100',
      accent: 'bg-sky-500',
      border: 'border-slate-300',
      text: 'text-slate-900',
    },
  },
  {
    id: 'warm-linen',
    name: 'Warm Linen & Sage',
    badge: 'Soft Editorial Porcelain',
    type: 'Light Mode',
    description: 'Calming warm ivory canvas with sage green accents and soft charcoal text. Reduces eye fatigue and clinical coldness for therapist consultations.',
    icon: Leaf,
    colors: {
      bg: 'bg-[#fcfbf7]',
      card: 'bg-[#f4f1ea]',
      accent: 'bg-emerald-600',
      border: 'border-[#e2ddd1]',
      text: 'text-stone-900',
    },
  },
  {
    id: 'executive',
    name: 'Midnight Executive',
    badge: 'Navy Slate & Cyan',
    type: 'Dark Mode',
    description: 'Deep midnight obsidian backdrop with electric cyan accents and sleek contrast. Ideal for eye relief during evening sessions.',
    icon: Moon,
    colors: {
      bg: 'bg-[#060913]',
      card: 'bg-slate-900',
      accent: 'bg-cyan-400',
      border: 'border-cyan-500/40',
      text: 'text-white',
    },
  },
  {
    id: 'sapphire',
    name: 'Royal Sapphire',
    badge: 'Cobalt Navy & Indigo',
    type: 'Dark Mode',
    description: 'Deep prestige clinical cobalt and sapphire blue. Provides high-end hospital administration authority and clarity.',
    icon: Gem,
    colors: {
      bg: 'bg-[#040817]',
      card: 'bg-[#0a1435]',
      accent: 'bg-indigo-400',
      border: 'border-indigo-500/40',
      text: 'text-indigo-50',
    },
  },
  {
    id: 'emerald',
    name: 'Emerald Health',
    badge: 'Forest Surgical & Mint',
    type: 'Dark Mode',
    description: 'Organic surgical teal and forest green with radiant mint status indicators. Renowned for calming visual clinical ergonomics.',
    icon: Leaf,
    colors: {
      bg: 'bg-[#030e0b]',
      card: 'bg-[#09231c]',
      accent: 'bg-emerald-400',
      border: 'border-emerald-500/40',
      text: 'text-emerald-50',
    },
  },
  {
    id: 'amethyst',
    name: 'Amethyst Luxury',
    badge: 'Imperial Plum & Rose',
    type: 'Dark Mode',
    description: 'Subtle imperial violet tones with rose quartz highlights. Gives a specialized, premium child-psychology aesthetic.',
    icon: Sparkles,
    colors: {
      bg: 'bg-[#0a0512]',
      card: 'bg-[#150b26]',
      accent: 'bg-purple-400',
      border: 'border-purple-500/40',
      text: 'text-purple-50',
    },
  },
  {
    id: 'nordic',
    name: 'Nordic Frost',
    badge: 'Arctic Slate & Ice Blue',
    type: 'Dark Mode',
    description: 'Scandinavian minimalist deep slate with cool glacier blue accents. Zero clutter, sharp borders, and pristine typography.',
    icon: Zap,
    colors: {
      bg: 'bg-[#0b121c]',
      card: 'bg-[#152133]',
      accent: 'bg-sky-400',
      border: 'border-slate-600',
      text: 'text-slate-100',
    },
  },
  {
    id: 'obsidian',
    name: 'Obsidian Minimal',
    badge: 'Pure OLED Black & Amber',
    type: 'Dark Mode',
    description: 'Ultra-modern pure pitch black OLED canvas with surgical amber status markers. Absolute minimal distraction for executive director dashboards.',
    icon: Compass,
    colors: {
      bg: 'bg-black',
      card: 'bg-neutral-900',
      accent: 'bg-amber-400',
      border: 'border-neutral-800',
      text: 'text-neutral-100',
    },
  },
];

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  user,
  schedule,
  existingUsers,
  onSave,
  theme = 'clinical-light',
  onSelectTheme,
  initialTab = 'profile',
  currentUser,
  onOpenManageUsers,
  onUpdatePassword,
  onDeleteUser,
  onAddUser,
}) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';

  const [activeTab, setActiveTab] = useState<'profile' | 'theme' | 'shifts' | 'security' | 'accounts'>(initialTab);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [title, setTitle] = useState('');
  const [role, setRole] = useState<'admin' | 'staff'>('staff');
  const [department, setDepartment] = useState('Occupational Therapy (OT)');
  const [shift, setShift] = useState('12:30 PM TO 06:00 PM');
  const [shiftStart, setShiftStart] = useState('12:30');
  const [shiftEnd, setShiftEnd] = useState('18:00');
  const [branch, setBranch] = useState('Johar Branch (Main Branch)');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [slotDuration, setSlotDuration] = useState<number>(45);

  const [error, setError] = useState<string | null>(null);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState<string | null>(null);

  // Accounts & Passwords tab state
  const [accountSearch, setAccountSearch] = useState('');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingPasswordUser, setEditingPasswordUser] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [isBioRegistered, setIsBioRegistered] = useState(false);
  const [bioNotice, setBioNotice] = useState<string | null>(null);

  const isAdminViewer =
    currentUser?.role === 'admin' ||
    currentUser?.category === 'admin' ||
    currentUser?.role === 'management' ||
    user?.role === 'admin';

  // Sync state with current user and schedule when opened
  useEffect(() => {
    if (user?.username) {
      setIsBioRegistered(isBiometricRegistered(user.username));
    }
  }, [user, isOpen]);

  // Sync state with current user and schedule when opened
  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (user && isOpen) {
      setName(user.name || '');
      setUsername(user.username || '');
      setPassword(user.pass || '');
      setShowPassword(false);
      setTitle(user.title || '');
      setRole(user.role || 'staff');
      setDepartment(user.dept || schedule?.department || 'Occupational Therapy (OT)');
      setShift(schedule?.shift || '12:30 PM TO 06:00 PM');
      setShiftStart(user.shiftStart || '12:30');
      setShiftEnd(user.shiftEnd || '18:00');
      const rawBranch = user.branch || schedule?.branch || '';
      const normalizedBranch = rawBranch.toLowerCase().includes('pechs')
        ? 'PECHS Branch'
        : 'Johar Branch (Main Branch)';
      setBranch(normalizedBranch);
      setPhone(user.phone || '');
      setEmail(user.email || '');
      setSlotDuration(user.slotDuration || 45);
      setError(null);
      setSavedSuccessMsg(null);
      setActiveTab(initialTab);
    }
  }, [user, schedule, isOpen, initialTab]);

  if (!isOpen || !user) return null;

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
    let generated = '';
    for (let i = 0; i < 9; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(generated);
    setShowPassword(true);
  };

  const handleApplyShiftPreset = (preset: { label: string; start: string; end: string }) => {
    setShift(preset.label);
    setShiftStart(preset.start);
    setShiftEnd(preset.end);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUsername = username.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanPassword = password.trim();

    if (!cleanName) {
      setError('Please enter the full name.');
      setActiveTab('profile');
      return;
    }
    if (!cleanUsername) {
      setError('Username ID cannot be empty.');
      setActiveTab('profile');
      return;
    }
    if (!cleanPassword) {
      setError('Password cannot be empty.');
      setActiveTab('security');
      return;
    }

    // Check if username changed and is already taken
    if (cleanUsername !== user.username.toLowerCase() && existingUsers[cleanUsername]) {
      setError(`Username '${cleanUsername}' is already assigned to another account.`);
      setActiveTab('profile');
      return;
    }

    // Generate initials for avatar
    const nameParts = cleanName.replace(/^(ms\.|mr\.|dr\.|mrs\.)\s+/i, '').trim().split(/\s+/).filter(Boolean);
    const initials =
      nameParts.length >= 2 && nameParts[0] && nameParts[1]
        ? (nameParts[0].charAt(0) + nameParts[1].charAt(0)).toUpperCase()
        : cleanName.slice(0, 2).toUpperCase() || 'TH';

    const updatedUser: UserAccount = {
      ...user,
      name: cleanName,
      username: cleanUsername,
      pass: cleanPassword,
      role,
      title: title.trim() || (role === 'admin' ? 'Admin / Manager' : 'Staff Therapist'),
      avatarInitials: initials,
      dept: department,
      shiftStart,
      shiftEnd,
      branch,
      phone: phone.trim(),
      email: email.trim(),
      slotDuration,
    };

    const scheduleUpdates = {
      title: cleanName,
      department,
      shift,
      branch,
    };

    onSave(user.username, updatedUser, scheduleUpdates);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in overflow-y-auto">
      <div
        className={`w-full max-w-3xl rounded-3xl border shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh] ${
          isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700/80 text-white'
        }`}
      >
        {/* Header */}
        <div
          className={`p-4 sm:p-5 border-b flex items-center justify-between ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/90 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-2xl border ${
                isLight
                  ? 'bg-sky-100 text-sky-800 border-sky-300'
                  : 'bg-indigo-600/20 text-indigo-400 border-indigo-500/30'
              }`}
            >
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className={`font-black text-base sm:text-lg tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Portal Settings & Profile
                </h3>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                    isLight
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  }`}
                >
                  Live Sync
                </span>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Configure themes, user profile details, hospital shift hours and credentials
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div
          className={`px-4 sm:px-6 pt-3 pb-0 border-b flex items-center gap-2 overflow-x-auto ${
            isLight ? 'bg-slate-100/70 border-slate-200' : 'bg-slate-950/60 border-slate-800'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`pb-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'profile'
                ? isLight
                  ? 'border-sky-600 text-sky-800'
                  : 'border-cyan-400 text-cyan-300'
                : isLight
                ? 'border-transparent text-slate-600 hover:text-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Profile & Account</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('theme')}
            className={`pb-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap relative ${
              activeTab === 'theme'
                ? isLight
                  ? 'border-sky-600 text-sky-800'
                  : 'border-cyan-400 text-cyan-300'
                : isLight
                ? 'border-transparent text-slate-600 hover:text-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Themes & Appearance</span>
            <span
              className={`text-[9px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                isLight ? 'bg-sky-200 text-sky-900' : 'bg-cyan-500/20 text-cyan-300'
              }`}
            >
              8 Themes
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shifts')}
            className={`pb-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'shifts'
                ? isLight
                  ? 'border-sky-600 text-sky-800'
                  : 'border-cyan-400 text-cyan-300'
                : isLight
                ? 'border-transparent text-slate-600 hover:text-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Shift & Timings</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`pb-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'security'
                ? isLight
                  ? 'border-sky-600 text-sky-800'
                  : 'border-cyan-400 text-cyan-300'
                : isLight
                ? 'border-transparent text-slate-600 hover:text-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Security & Password</span>
          </button>

          {isAdminViewer && (
            <button
              type="button"
              onClick={() => setActiveTab('accounts')}
              className={`pb-3 px-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'accounts'
                  ? isLight
                    ? 'border-indigo-600 text-indigo-800'
                    : 'border-indigo-400 text-indigo-300'
                  : isLight
                  ? 'border-transparent text-slate-600 hover:text-slate-900'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
              <span>Accounts & Passwords</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded-full font-mono font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                Admin
              </span>
            </button>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {error && (
            <div
              className={`p-3.5 rounded-2xl border font-bold ${
                isLight
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
              }`}
            >
              {error}
            </div>
          )}

          {savedSuccessMsg && (
            <div
              className={`p-3.5 rounded-2xl border font-bold flex items-center gap-2 ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>{savedSuccessMsg}</span>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 1: THEMES & APPEARANCE (Directly in Settings as requested) */}
          {/* ========================================================================= */}
          {activeTab === 'theme' && (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                  isLight ? 'bg-sky-50/70 border-sky-200 text-slate-800' : 'bg-cyan-950/20 border-cyan-800/40 text-cyan-100'
                }`}
              >
                <div>
                  <h4 className="font-bold text-xs">Clinical Visual Appearance & Theme Studio</h4>
                  <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Select from 8 curated high-contrast clinical light and executive dark color themes. All changes apply immediately across all modules.
                  </p>
                </div>
                <div
                  className={`px-3 py-1 rounded-xl text-xs font-bold border shrink-0 ${
                    isLight
                      ? 'bg-white border-sky-300 text-sky-900 shadow-sm'
                      : 'bg-slate-900 border-cyan-500/40 text-cyan-300'
                  }`}
                >
                  Active: {THEME_OPTIONS.find((t) => t.id === theme)?.name || 'Custom'}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {THEME_OPTIONS.map((opt) => {
                  const isSelected = theme === opt.id;
                  const Icon = opt.icon;

                  return (
                    <div
                      key={opt.id}
                      onClick={() => {
                        if (onSelectTheme) {
                          onSelectTheme(opt.id);
                          setSavedSuccessMsg(`Applied theme: ${opt.name}`);
                          setTimeout(() => setSavedSuccessMsg(null), 2500);
                        }
                      }}
                      className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative flex flex-col justify-between ${
                        isSelected
                          ? isLight
                            ? 'border-sky-600 bg-sky-50/50 shadow-md ring-2 ring-sky-500/20'
                            : 'border-cyan-400 bg-slate-950/80 shadow-lg shadow-cyan-950/40 ring-2 ring-cyan-400/20'
                          : isLight
                          ? 'border-slate-200 bg-white hover:border-slate-400 hover:shadow-sm'
                          : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                      }`}
                    >
                      {/* Top row */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`p-2 rounded-xl ${
                                opt.id === 'clinical-light'
                                  ? 'bg-amber-100 text-amber-700 border border-amber-300'
                                  : 'bg-slate-900 text-cyan-400 border border-slate-800'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className={`font-black text-xs ${isLight ? 'text-slate-900' : 'text-white'}`}>
                                  {opt.name}
                                </span>
                                <span
                                  className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                                    opt.type === 'Light Mode'
                                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                      : 'bg-slate-800 text-slate-300 border border-slate-700'
                                  }`}
                                >
                                  {opt.type}
                                </span>
                              </div>
                              <span className={`text-[10px] block ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                                {opt.badge}
                              </span>
                            </div>
                          </div>

                          {isSelected ? (
                            <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                          ) : (
                            <div
                              className={`w-6 h-6 rounded-full border-2 shrink-0 ${
                                isLight ? 'border-slate-300' : 'border-slate-700'
                              }`}
                            />
                          )}
                        </div>

                        <p className={`text-[11px] leading-relaxed mb-3 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {opt.description}
                        </p>
                      </div>

                      {/* Palette Color Swatch Preview */}
                      <div
                        className={`p-2 rounded-xl border flex items-center justify-between ${
                          isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900/90 border-slate-800'
                        }`}
                      >
                        <span className={`text-[10px] font-bold ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                          Palette Swatches:
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-4 h-4 rounded-full border border-slate-400 shadow-2xs ${opt.colors.bg}`}
                            title="Background"
                          />
                          <span
                            className={`w-4 h-4 rounded-full border border-slate-400 shadow-2xs ${opt.colors.card}`}
                            title="Cards"
                          />
                          <span
                            className={`w-4 h-4 rounded-full border border-slate-400 shadow-2xs ${opt.colors.accent}`}
                            title="Accent"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Contrast Note for Hospital Pure Light */}
              <div
                className={`p-3 rounded-2xl border text-[11px] flex items-center gap-2.5 ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-emerald-950/20 border-emerald-800/40 text-emerald-300'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>
                  <strong>High Contrast Guard:</strong> Headings in <em>Hospital Pure Light</em> are calibrated in deep slate-900 / navy black for maximum legibility in bright clinical room daylight.
                </span>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: PROFILE & IDENTITY */}
          {/* ========================================================================= */}
          {activeTab === 'profile' && (
            <div className="space-y-4">
              {/* Role Selector */}
              <div>
                <label className={`block text-[11px] font-bold uppercase tracking-wider mb-2 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                  Account Access Level
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('staff')}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      role === 'staff'
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-sm'
                          : 'bg-emerald-600/20 border-emerald-500 text-white shadow-sm'
                        : isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                        : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className={`p-2 rounded-xl bg-emerald-500/20 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`font-bold text-xs ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        Therapist / Staff
                      </div>
                      <div className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        Personal schedule & department attendance
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('admin')}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                      role === 'admin'
                        ? isLight
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-900 shadow-sm'
                          : 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm'
                        : isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                        : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className={`p-2 rounded-xl bg-indigo-500/20 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`}>
                      <Shield className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`font-bold text-xs ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        Admin / Clinical Director
                      </div>
                      <div className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        Full hospital controls & audit roster
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Full Name & Username */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className={`block font-bold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Full Name (Clinical Display) *
                  </label>
                  <div className="relative">
                    <User className={`w-4 h-4 absolute left-3 top-3 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. MS. MAHAM / DR. TAHIR"
                      className={`w-full border rounded-xl pl-9 pr-3 py-2.5 font-bold uppercase focus:outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                          : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className={`block font-bold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Login Username / ID *
                  </label>
                  <div className="relative">
                    <KeyRound className={`w-4 h-4 absolute left-3 top-3 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                      placeholder="e.g. maham or tahir"
                      className={`w-full border rounded-xl pl-9 pr-3 py-2.5 font-mono lowercase focus:outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                          : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Designation & Department */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className={`block font-bold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Clinical Title / Designation
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Senior Occupational Therapist"
                    className={`w-full border rounded-xl p-2.5 focus:outline-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                        : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className={`block font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                      Department Unit <span className="text-[10px] text-indigo-400 font-normal">(Free text or click chip)</span>
                    </label>
                    <span className="text-[10px] text-slate-400">Type freely</span>
                  </div>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. Management & Coordination, Occupational Therapy, Front Desk..."
                    className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                        : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                    }`}
                  />
                  <div className="flex flex-wrap gap-1 mt-2">
                    {DEPARTMENTS.map((dept) => (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => setDepartment(dept)}
                        className={`text-[10px] px-2 py-0.5 rounded-lg border transition-all cursor-pointer ${
                          department === dept
                            ? isLight
                              ? 'bg-sky-100 border-sky-400 text-sky-900 font-bold'
                              : 'bg-cyan-500/20 border-cyan-400 text-cyan-300 font-bold'
                            : isLight
                            ? 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {dept}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Campus Branch, Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className={`block font-bold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Campus Branch
                  </label>
                  <div className="relative">
                    <Building2 className={`w-4 h-4 absolute left-3 top-3 pointer-events-none ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
                    <select
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      className={`w-full border rounded-xl pl-9 pr-3 py-2.5 focus:outline-none text-xs font-semibold cursor-pointer ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                          : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                      }`}
                    >
                      <option value="Johar Branch (Main Branch)">Johar Branch (Main Branch & Head Office)</option>
                      <option value="PECHS Branch">PECHS Branch Campus</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className={`block font-bold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className={`w-4 h-4 absolute left-3 top-3 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+92 300 1234567"
                      className={`w-full border rounded-xl pl-9 pr-3 py-2.5 focus:outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                          : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className={`block font-bold mb-1 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className={`w-4 h-4 absolute left-3 top-3 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="staff@therapyhub.com"
                      className={`w-full border rounded-xl pl-9 pr-3 py-2.5 focus:outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                          : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: SHIFT & TIMINGS */}
          {/* ========================================================================= */}
          {activeTab === 'shifts' && (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-2xl border space-y-3 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/25 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <label className={`block font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Shift Timing (Displayed on Roster & Patients Table)
                  </label>
                  <span className={`text-[10px] ${isLight ? 'text-slate-600 font-semibold' : 'text-slate-400'}`}>
                    Quick Presets Below
                  </span>
                </div>

                <input
                  type="text"
                  value={shift}
                  onChange={(e) => setShift(e.target.value)}
                  placeholder="e.g. 12:30 PM TO 06:00 PM"
                  className={`w-full border rounded-xl p-2.5 font-bold uppercase focus:outline-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                      : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                  }`}
                />

                {/* Shift Presets */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {SHIFT_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handleApplyShiftPreset(p)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer ${
                        shift === p.label
                          ? isLight
                            ? 'bg-sky-100 border-sky-400 text-sky-900 shadow-xs'
                            : 'bg-cyan-600/30 border-cyan-500 text-cyan-300'
                          : isLight
                          ? 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Attendance 24h Window */}
                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t ${
                    isLight ? 'border-slate-200' : 'border-slate-800/80'
                  }`}
                >
                  <div>
                    <label className={`block text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                      GPS Check-In Start (24h)
                    </label>
                    <input
                      type="time"
                      value={shiftStart}
                      onChange={(e) => setShiftStart(e.target.value)}
                      className={`w-full border rounded-xl p-2 font-mono ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-950 border-slate-700/80 text-white'
                      }`}
                    />
                  </div>

                  <div>
                    <label className={`block text-[11px] mb-1 font-semibold ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                      GPS Check-Out End (24h)
                    </label>
                    <input
                      type="time"
                      value={shiftEnd}
                      onChange={(e) => setShiftEnd(e.target.value)}
                      className={`w-full border rounded-xl p-2 font-mono ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-950 border-slate-700/80 text-white'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Default Slot Duration Gap */}
              <div
                className={`p-4 rounded-2xl border ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/25 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <label className={`block font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Session Duration Gap
                  </label>
                  <span className={`text-[10px] ${isLight ? 'text-slate-600 font-semibold' : 'text-slate-400'}`}>
                    Auto +45m button step
                  </span>
                </div>
                <select
                  value={slotDuration}
                  onChange={(e) => setSlotDuration(Number(e.target.value))}
                  className={`w-full border rounded-xl p-2.5 text-xs font-bold cursor-pointer focus:outline-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                      : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                  }`}
                >
                  <option value={30}>30 Minutes Per Session</option>
                  <option value={45}>45 Minutes Per Session (Clinical Standard)</option>
                  <option value={50}>50 Minutes Per Session</option>
                  <option value={60}>60 Minutes Per Session</option>
                </select>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: SECURITY & PASSWORD */}
          {/* ========================================================================= */}
          {activeTab === 'security' && (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-2xl border space-y-3 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-black/25 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <label className={`block font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    Account Password *
                  </label>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="text-[11px] font-bold text-cyan-500 hover:text-cyan-600 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Auto Generate</span>
                  </button>
                </div>

                <div className="relative">
                  <KeyRound className={`w-4 h-4 absolute left-3 top-3 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password..."
                    className={`w-full border rounded-xl pl-9 pr-10 py-2.5 font-mono focus:outline-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500'
                        : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className={`absolute right-3 top-3 transition-colors cursor-pointer ${
                      isLight ? 'text-slate-400 hover:text-slate-700' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Ensure passwords are communicated safely to staff members for individual biometric/GPS check-in.
                </p>
              </div>

              {/* Fingerprint / Biometric Setup Card */}
              <div
                className={`p-4 rounded-2xl border space-y-3 ${
                  isLight ? 'bg-cyan-50/70 border-cyan-200' : 'bg-cyan-950/20 border-cyan-800/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        isLight
                          ? 'bg-cyan-100 text-cyan-700 border-cyan-300'
                          : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
                      }`}
                    >
                      <Fingerprint className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                          Device Fingerprint / Biometric Login
                        </h4>
                        <span
                          className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                            isBioRegistered
                              ? isLight
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                              : isLight
                              ? 'bg-slate-200 text-slate-700 border-slate-300'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {isBioRegistered ? 'ACTIVE ON THIS DEVICE' : 'NOT ENABLED'}
                        </span>
                      </div>
                      <p className={`text-[11px] mt-0.5 leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isBioRegistered
                          ? `Aap is device par fingerprint sensor se 1-touch login kar saktay hain.`
                          : `Is device par fingerprint register karein taake login screen par password type kiye bina login ho sake.`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      if (!user) return;
                      setBioNotice(null);
                      if (isBioRegistered) {
                        removeBiometric(user.username);
                        setIsBioRegistered(false);
                        setBioNotice('Fingerprint removed from this device.');
                      } else {
                        const res = await registerBiometric(user);
                        if (res.success) {
                          setIsBioRegistered(true);
                          setBioNotice(res.message);
                        } else {
                          setBioNotice(res.message);
                        }
                      }
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                      isBioRegistered
                        ? isLight
                          ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300'
                          : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-md'
                    }`}
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    <span>{isBioRegistered ? 'Remove Fingerprint' : 'Register Fingerprint'}</span>
                  </button>
                </div>

                {bioNotice && (
                  <div
                    className={`text-[11px] p-2.5 rounded-xl border font-medium ${
                      isLight
                        ? 'bg-cyan-100/70 border-cyan-300 text-cyan-900'
                        : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                    }`}
                  >
                    {bioNotice}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 5: ACCOUNTS & PASSWORDS (ADMIN ONLY) */}
          {/* ========================================================================= */}
          {activeTab === 'accounts' && isAdminViewer && (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isLight ? 'bg-indigo-50/80 border-indigo-200 text-slate-900' : 'bg-indigo-950/30 border-indigo-900/50 text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm">Staff & Therapist Accounts Directory</h4>
                    <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      View login usernames, designations, and manage passwords. Lead Admin Zohaib's primary credentials remain strictly encrypted and viewable only by Zohaib Anwar.
                    </p>
                  </div>
                </div>

                {onOpenManageUsers && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenManageUsers();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer shadow-md shadow-indigo-600/25 active:scale-95"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Open Accounts Studio</span>
                  </button>
                )}
              </div>

              {/* Search Box */}
              <div className="relative">
                <Search className={`w-4 h-4 absolute left-3.5 top-3 ${isLight ? 'text-slate-400' : 'text-slate-500'}`} />
                <input
                  type="text"
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  placeholder="Search staff by username, name, title or department..."
                  className={`w-full border rounded-xl pl-10 pr-4 py-2 text-xs focus:outline-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                      : 'bg-slate-950 border-slate-700/80 text-white focus:border-indigo-500'
                  }`}
                />
              </div>

              {/* Accounts List */}
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {Object.values(existingUsers || {})
                  .filter((u): u is UserAccount => Boolean(u && typeof u === 'object' && 'username' in u && (u as UserAccount).username))
                  .filter((u) => {
                    const q = accountSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (u.username || '').toLowerCase().includes(q) ||
                      (u.name || '').toLowerCase().includes(q) ||
                      (u.title || '').toLowerCase().includes(q) ||
                      (u.dept || '').toLowerCase().includes(q) ||
                      (u.role || '').toLowerCase().includes(q)
                    );
                  })
                  .map((acc) => {
                    const isTargetZohaib =
                      (acc.username || '').toLowerCase() === 'zohaib' ||
                      (acc.name || '').toLowerCase().includes('zohaib');
                    const isViewerZohaib =
                      (currentUser?.username || user?.username || '').toLowerCase() === 'zohaib' ||
                      (currentUser?.name || user?.name || '').toLowerCase().includes('zohaib');
                    const isProtectedFromViewer = isTargetZohaib && !isViewerZohaib;
                    const isPassVisible = !!visiblePasswords[acc.username];
                    const isEditingPass = editingPasswordUser === acc.username;

                    return (
                      <div
                        key={acc.username}
                        className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                          isLight
                            ? 'bg-white border-slate-200 hover:border-indigo-300 shadow-sm'
                            : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                              acc.role === 'admin'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'bg-cyan-600/20 text-cyan-400 border border-cyan-500/30'
                            }`}
                          >
                            {(acc.name || acc.username || '?').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`font-bold text-xs truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                                {acc.name}
                              </span>
                              <span
                                className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                                  isLight ? 'bg-slate-200 text-slate-800' : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                @{acc.username}
                              </span>
                              {acc.role === 'admin' && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                    isLight
                                      ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                                      : 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30'
                                  }`}
                                >
                                  Admin
                                </span>
                              )}
                            </div>
                            <div className={`text-[11px] truncate ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              {acc.title || acc.role} • {acc.dept || 'Therapy Hub PECHS'}
                            </div>
                          </div>
                        </div>

                        {/* Credentials box */}
                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          {isProtectedFromViewer ? (
                            <div
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs ${
                                isLight
                                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                              }`}
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                              <span className="font-mono font-bold tracking-wider">••••••••••••</span>
                              <span
                                className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                                  isLight ? 'bg-amber-200 text-amber-900' : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                Protected (Lead Admin Zohaib)
                              </span>
                            </div>
                          ) : isEditingPass ? (
                            <div
                              className={`flex items-center gap-1.5 p-1 rounded-xl border ${
                                isLight ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-700'
                              }`}
                            >
                              <input
                                type="text"
                                value={newPasswordInput}
                                onChange={(e) => setNewPasswordInput(e.target.value)}
                                placeholder="New password"
                                className={`bg-transparent px-2 py-1 text-xs focus:outline-none w-28 font-mono ${
                                  isLight ? 'text-slate-900' : 'text-white'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (newPasswordInput.trim() && onUpdatePassword) {
                                    onUpdatePassword(acc.username, newPasswordInput.trim());
                                    setEditingPasswordUser(null);
                                    setNewPasswordInput('');
                                    setSavedSuccessMsg(`Password for @${acc.username} updated!`);
                                    setTimeout(() => setSavedSuccessMsg(null), 2500);
                                  }
                                }}
                                className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPasswordUser(null)}
                                className={`px-2 py-1 text-xs cursor-pointer ${
                                  isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs ${
                                isLight
                                  ? 'bg-slate-100 border-slate-200 text-slate-800'
                                  : 'bg-slate-900 border-slate-800 text-slate-200'
                              }`}
                            >
                              <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Pass:</span>
                              <span className="font-mono font-bold">
                                {isPassVisible ? acc.pass : '••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setVisiblePasswords((prev) => ({
                                    ...prev,
                                    [acc.username]: !prev[acc.username],
                                  }))
                                }
                                title={isPassVisible ? 'Hide Password' : 'Show Password'}
                                className={`p-1 cursor-pointer ${
                                  isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                {isPassVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  try {
                                    if (navigator?.clipboard?.writeText) {
                                      navigator.clipboard.writeText(`Username: ${acc.username}\nPassword: ${acc.pass}`);
                                    }
                                  } catch (err) {
                                    console.warn('Clipboard error', err);
                                  }
                                  setCopiedKey(acc.username);
                                  setTimeout(() => setCopiedKey(null), 2000);
                                }}
                                title="Copy ID & Password"
                                className="text-slate-500 hover:text-emerald-500 p-1 cursor-pointer"
                              >
                                {copiedKey === acc.username ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {onUpdatePassword && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPasswordUser(acc.username);
                                    setNewPasswordInput(acc.pass || '');
                                  }}
                                  className="text-[11px] text-indigo-500 hover:text-indigo-400 underline font-medium cursor-pointer ml-1"
                                >
                                  Edit
                                </button>
                              )}
                              {onDeleteUser && !isProtectedFromViewer && acc.username !== (currentUser?.username || user?.username) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onDeleteUser && acc.username) {
                                      onDeleteUser(acc.username);
                                    }
                                  }}
                                  title={`Delete account @${acc.username}`}
                                  className={`p-1 rounded-md border transition-all cursor-pointer ml-1 ${
                                    isLight
                                      ? 'text-rose-600 hover:text-rose-800 hover:bg-rose-100 border-rose-300'
                                      : 'text-rose-400 hover:text-rose-200 hover:bg-rose-500/20 border-rose-500/30'
                                  }`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Modal Footer */}
          <div
            className={`flex items-center justify-between pt-4 border-t ${
              isLight ? 'border-slate-200' : 'border-slate-800'
            }`}
          >
            <div className={`text-[11px] flex items-center gap-1.5 ${isLight ? 'text-slate-600 font-medium' : 'text-slate-400'}`}>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Instant sync across roster & schedules</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                Close
              </button>

              <button
                type="submit"
                className="px-5 py-2 bg-gradient-to-r from-sky-600 via-indigo-600 to-teal-600 hover:from-sky-500 hover:to-teal-500 text-white rounded-xl font-bold shadow-lg shadow-sky-900/30 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
              >
                <Save className="w-4 h-4" />
                <span>Save Changes Everywhere</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
