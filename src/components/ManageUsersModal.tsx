import React, { useState } from 'react';
import {
  X,
  UserPlus,
  Shield,
  User,
  Lock,
  Eye,
  EyeOff,
  Copy,
  Check,
  Trash2,
  KeyRound,
  Search,
  Users,
  UserCog,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Briefcase,
  Building2,
  Building,
  Star,
  AlertTriangle,
  Sparkles,
  Calendar,
} from 'lucide-react';
import { UserAccount, TherapistSchedule, UserPermissions, normalizeBranchId, getBranchDisplayName, isZohaibAdmin } from '../types';
import { generateUUID } from '../utils/offlineStorage';

interface ManageUsersModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  users: Record<string, UserAccount>;
  onAddUser: (user: UserAccount, newSchedule?: TherapistSchedule) => void;
  onUpdatePassword: (username: string, newPass: string) => void;
  onDeleteUser: (username: string) => void;
  onOpenEditProfile?: (user: UserAccount) => void;
  onUpdatePermissions?: (username: string, permissions: UserPermissions) => void;
  schedules?: Record<string, TherapistSchedule>;
  onDeleteTherapist?: (key: string) => void;
  theme?: string;
}

export const ManageUsersModal: React.FC<ManageUsersModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  users,
  onAddUser,
  onUpdatePassword,
  onDeleteUser,
  onOpenEditProfile,
  onUpdatePermissions,
  schedules = {},
  onDeleteTherapist,
  theme,
}) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const [activeTab, setActiveTab] = useState<'create' | 'directory' | 'specialists'>('create');
  const [accountType, setAccountType] = useState<'admin' | 'management' | 'therapist'>('management');
  const [managementRoleType, setManagementRoleType] = useState<'admin' | 'coordinator'>('admin');
  const [autoCreateSpecialistRoster, setAutoCreateSpecialistRoster] = useState<boolean>(true);
  const [deletingTherapistKey, setDeletingTherapistKey] = useState<string | null>(null);

  // Form Fields
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('Co-ordinator');
  const [password, setPassword] = useState('');
  const [showPasswordInput, setShowPasswordInput] = useState(false);

  // Feature Access Rights / Permissions
  const [permAttendance, setPermAttendance] = useState(true);
  const [permPatientAtt, setPermPatientAtt] = useState(true);
  const [permMessages, setPermMessages] = useState(true);
  const [permDocuments, setPermDocuments] = useState(true);
  const [permEditSchedule, setPermEditSchedule] = useState(false);

  // Branch assignment for new employee
  const [accountBranch, setAccountBranch] = useState<'johar' | 'pechs'>('johar');

  // Department & Shift fields (Free text & chips)
  const [department, setDepartment] = useState('Management & Coordination');
  const [shift, setShift] = useState('12:30 PM TO 06:00 PM');
  const [staffKey, setStaffKey] = useState('');

  // Directory UI State
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryBranchFilter, setDirectoryBranchFilter] = useState<'all' | 'johar' | 'pechs'>('all');
  const [inlineDeleteTarget, setInlineDeleteTarget] = useState<string | null>(null);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingPasswordUser, setEditingPasswordUser] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [formError, setFormError] = useState('');

  const POPULAR_DEPARTMENTS = [
    'Management & Coordination',
    'Administration',
    'Front Desk & Reception',
    'Operations & HR',
    'Finance & Accounts',
    'Occupational Therapy (OT)',
    'Speech Therapy (ST)',
    'Behavioral Therapy (BT)',
    'Physical Therapy (PT)',
    'Clinical Psychology',
  ];

  if (!isOpen) return null;

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    let pass = '';
    for (let i = 0; i < 8; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(pass);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanUser = username.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanPass = password.trim();

    if (!cleanUser || !cleanName || !cleanPass) {
      setFormError('Please fill in username, full name, and password.');
      return;
    }

    if (users[cleanUser]) {
      setFormError(`An account with username "${cleanUser}" already exists.`);
      return;
    }

    const permissions: UserPermissions = {
      canAccessAttendance: permAttendance,
      canAccessPatientAttendance: permPatientAtt,
      canAccessMessages: permMessages,
      canAccessDocuments: permDocuments,
      canEditSchedule: accountType === 'admin' ? true : permEditSchedule,
    };

    const branchFullName = accountBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch';
    const isClinicalSpecialist =
      accountType === 'therapist' ||
      autoCreateSpecialistRoster ||
      /therap|psychol|clinical|rehab|speech|occupational|physio|behavior/i.test(department) ||
      /therap|psychol|clinical|rehab|speech|occupational|physio|behavior/i.test(title);
    const shouldCreateRoster = isClinicalSpecialist;
    const cleanKey = (staffKey.trim() || cleanName).toUpperCase();

    // Standard clinical slots (12:30 PM to 06:00 PM standard 45-min sessions with Lunch/Prayer break)
    const newSchedule: TherapistSchedule | undefined = shouldCreateRoster
      ? {
          key: cleanKey,
          title: cleanName,
          shift: shift.trim() || '12:30 PM TO 06:00 PM',
          branch: branchFullName,
          department: department.trim() || (accountType === 'therapist' ? 'Occupational Therapy (OT)' : 'Clinical Services'),
          slots: [
            { id: generateUUID(), time: '12:30 PM - 01:15 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
            { id: generateUUID(), time: '01:15 PM - 02:00 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
            { id: generateUUID(), time: '02:00 PM - 02:30 PM', isBreak: true, mon: 'LUNCH / PRAYER BREAK', tue: 'LUNCH / PRAYER BREAK', wed: 'LUNCH / PRAYER BREAK', thu: 'LUNCH / PRAYER BREAK', fri: 'LUNCH / PRAYER BREAK', sat: 'LUNCH / PRAYER BREAK' },
            { id: generateUUID(), time: '02:30 PM - 03:15 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
            { id: generateUUID(), time: '03:15 PM - 04:00 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
            { id: generateUUID(), time: '04:00 PM - 04:45 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
            { id: generateUUID(), time: '04:45 PM - 05:30 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
            { id: generateUUID(), time: '05:30 PM - 06:00 PM', isBreak: false, mon: '', tue: '', wed: '', thu: '', fri: '', sat: '' },
          ],
        }
      : undefined;

    if (accountType === 'admin') {
      const newAdmin: UserAccount = {
        username: cleanUser,
        name: cleanName,
        pass: cleanPass,
        role: 'admin',
        category: 'admin',
        title: title.trim() || 'Admin Officer',
        dept: department.trim() || 'Administration',
        branch: branchFullName,
        staffKey: shouldCreateRoster ? cleanKey : 'ALL',
        avatarInitials: cleanName.slice(0, 2).toUpperCase(),
        permissions: {
          canAccessAttendance: true,
          canAccessPatientAttendance: true,
          canAccessMessages: true,
          canAccessDocuments: true,
          canEditSchedule: true,
        },
      };
      onAddUser(newAdmin, newSchedule);
    } else if (accountType === 'management') {
      // Management / Custom Role Staff
      const isCustomAdmin = managementRoleType === 'admin';
      const newManagement: UserAccount = {
        username: cleanUser,
        name: cleanName,
        pass: cleanPass,
        role: isCustomAdmin ? 'admin' : 'management',
        category: isCustomAdmin ? 'admin' : 'management',
        title: title.trim() || (isCustomAdmin ? 'Operations Admin' : 'Co-ordinator'),
        customRoleName: title.trim() || (isCustomAdmin ? 'Operations Admin' : 'Co-ordinator'),
        dept: department.trim() || 'Management & Coordination',
        branch: branchFullName,
        staffKey: shouldCreateRoster ? cleanKey : 'ALL',
        avatarInitials: cleanName.slice(0, 2).toUpperCase(),
        permissions: isCustomAdmin
          ? {
              canAccessAttendance: true,
              canAccessPatientAttendance: true,
              canAccessMessages: true,
              canAccessDocuments: true,
              canEditSchedule: true,
            }
          : permissions,
      };
      onAddUser(newManagement, newSchedule);
    } else {
      // Clinical Specialist / Therapist
      const newStaff: UserAccount = {
        username: cleanUser,
        name: cleanName,
        pass: cleanPass,
        role: 'staff',
        category: 'therapist',
        title: title.trim() || 'Occupational Therapist',
        dept: department.trim() || 'Occupational Therapy (OT)',
        branch: branchFullName,
        staffKey: cleanKey,
        avatarInitials: cleanName.slice(0, 2).toUpperCase(),
        permissions,
      };
      onAddUser(newStaff, newSchedule);
    }

    // Reset Form
    setUsername('');
    setName('');
    setTitle('Co-ordinator');
    setPassword('');
    setStaffKey('');
    setActiveTab('directory');
  };

  const copyCredentials = (uname: string, pass: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(`Username: ${uname}\nPassword: ${pass}`);
      }
    } catch (err) {
      console.warn('Clipboard write error', err);
    }
    setCopiedKey(uname);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const togglePasswordVisibility = (uname: string) => {
    setVisiblePasswords((prev) => ({
      ...prev,
      [uname]: !prev[uname],
    }));
  };

  const handleSaveEditedPassword = (uname: string) => {
    const isTargetZohaib = (uname || '').toLowerCase() === 'zohaib';
    const isViewerZohaib = (currentUser?.username || '').toLowerCase() === 'zohaib' || (currentUser?.name || '').toLowerCase().includes('zohaib');
    if (isTargetZohaib && !isViewerZohaib) {
      return;
    }
    if (newPasswordInput.trim()) {
      onUpdatePassword(uname, newPasswordInput.trim());
      setEditingPasswordUser(null);
      setNewPasswordInput('');
    }
  };

  const userList: UserAccount[] = (Object.values(users || {}) as (UserAccount | undefined)[])
    .filter((u): u is UserAccount => Boolean(u && typeof u === 'object' && u.username && u.role !== 'parent'))
    .filter((u: UserAccount) => {
      // Filter by selected branch tab
      if (directoryBranchFilter !== 'all') {
        const uBranch = normalizeBranchId(u.branch);
        if (uBranch !== directoryBranchFilter) return false;
      }

      const q = directorySearch.trim().toLowerCase();
      if (!q) return true;
      return (
        (u.username || '').toLowerCase().includes(q) ||
        (u.name || '').toLowerCase().includes(q) ||
        (u.title || '').toLowerCase().includes(q) ||
        (u.dept || '').toLowerCase().includes(q) ||
        (u.branch || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    });

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className={`border rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden ${
        isLight
          ? 'bg-white border-slate-300 text-slate-900 shadow-slate-900/10'
          : 'bg-slate-900 border-slate-700/80 text-white'
      }`}>
        {/* Modal Header */}
        <div className={`p-5 border-b flex items-center justify-between ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/90 border-slate-800'
        }`}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-600/20 text-indigo-500 border border-indigo-500/30">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`font-bold text-base ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Account Management & Credentials
              </h3>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Create new Admin or Therapist accounts and manage login IDs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              isLight ? 'text-slate-400 hover:text-slate-800 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Toggle */}
        <div className={`px-5 pt-3 border-b flex items-center gap-3 ${
          isLight ? 'bg-slate-100/60 border-slate-200' : 'bg-slate-950/40 border-slate-800/80'
        }`}>
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`pb-3 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'create'
                ? 'border-indigo-500 text-indigo-500 font-bold'
                : isLight
                ? 'border-transparent text-slate-500 hover:text-slate-800'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Create New Account</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`pb-3 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'directory'
                ? 'border-indigo-500 text-indigo-500 font-bold'
                : isLight
                ? 'border-transparent text-slate-500 hover:text-slate-800'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Accounts Directory ({Object.keys(users || {}).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('specialists')}
            className={`pb-3 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'specialists'
                ? 'border-cyan-500 text-cyan-400 font-bold'
                : isLight
                ? 'border-transparent text-slate-500 hover:text-slate-800'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserCog className="w-4 h-4 text-cyan-400" />
            <span>Specialists & Rosters ({Object.keys(schedules || {}).length})</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'create' ? (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {/* Account Type Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className={`block text-xs font-semibold uppercase tracking-wider ${
                    isLight ? 'text-slate-700' : 'text-slate-300'
                  }`}>
                    Select Account Role & Category
                  </label>
                  <span className={`text-[11px] font-medium ${isLight ? 'text-indigo-600' : 'text-indigo-300'}`}>
                    {accountType === 'management'
                      ? 'Management / Non-Therapist Staff'
                      : accountType === 'admin'
                      ? 'Executive Administrator'
                      : 'Clinical Therapist'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* 1. Admin */}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountType('admin');
                      setTitle('Admin Officer');
                      setDepartment('Administration');
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                      accountType === 'admin'
                        ? isLight
                          ? 'bg-indigo-50 border-indigo-400 text-slate-900 shadow-sm ring-1 ring-indigo-400'
                          : 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm ring-1 ring-indigo-500/50'
                        : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-500 shrink-0">
                      <Shield className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Admin / Director</div>
                      <div className={`text-[10px] leading-snug mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        Full system access, schedules & rights
                      </div>
                    </div>
                  </button>

                  {/* 2. Management (Non-Therapist) */}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountType('management');
                      setTitle('Co-ordinator');
                      setDepartment('Management & Coordination');
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                      accountType === 'management'
                        ? isLight
                          ? 'bg-amber-50 border-amber-400 text-slate-900 shadow-sm ring-1 ring-amber-400'
                          : 'bg-amber-600/20 border-amber-500 text-white shadow-sm ring-1 ring-amber-500/50'
                        : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-600 shrink-0">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`text-xs font-bold ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>Management Staff</div>
                      <div className={`text-[10px] leading-snug mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        Custom role (Co-ordinator, Front Desk, HR) — Not a therapist
                      </div>
                    </div>
                  </button>

                  {/* 3. Clinical Therapist */}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountType('therapist');
                      setTitle('Occupational Therapist');
                      setDepartment('Occupational Therapy (OT)');
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                      accountType === 'therapist'
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-400 text-slate-900 shadow-sm ring-1 ring-emerald-400'
                          : 'bg-emerald-600/20 border-emerald-500 text-white shadow-sm ring-1 ring-emerald-500/50'
                        : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-600 shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`text-xs font-bold ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>Clinical Therapist</div>
                      <div className={`text-[10px] leading-snug mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        Patient session matrix & roster schedule
                      </div>
                    </div>
                  </button>
                </div>

                {/* Sub-Role Selector for Management Staff */}
                {accountType === 'management' && (
                  <div className={`mt-3 p-3.5 rounded-2xl border space-y-2.5 animate-in fade-in duration-200 ${
                    isLight ? 'bg-amber-50/70 border-amber-300' : 'bg-amber-950/20 border-amber-500/40'
                  }`}>
                    <div className="flex items-center justify-between">
                      <label className={`block text-xs font-bold ${isLight ? 'text-amber-900' : 'text-amber-200'}`}>
                        Management Staff Authority & Access Level
                      </label>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${
                        managementRoleType === 'admin'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      }`}>
                        {managementRoleType === 'admin' ? 'FULL ADMIN POWERS' : 'OPERATIONS CO-ORDINATOR'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setManagementRoleType('admin');
                          setTitle('Admin Manager');
                        }}
                        className={`p-2.5 rounded-xl border text-left flex items-start gap-2.5 cursor-pointer transition-all ${
                          managementRoleType === 'admin'
                            ? 'bg-amber-500/25 border-amber-400 text-white shadow-sm ring-1 ring-amber-400/50'
                            : isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                            : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <Shield className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <div className={`text-xs font-bold ${isLight ? 'text-amber-900' : 'text-amber-200'}`}>
                            Admin Authority (Full Access)
                          </div>
                          <div className={`text-[10px] leading-tight mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            Full admin like Lead Admin: sees all specialists, manages rosters & portal
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setManagementRoleType('coordinator');
                          setTitle('Co-ordinator');
                        }}
                        className={`p-2.5 rounded-xl border text-left flex items-start gap-2.5 cursor-pointer transition-all ${
                          managementRoleType === 'coordinator'
                            ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-sm ring-1 ring-cyan-400/50'
                            : isLight
                            ? 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                            : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <Briefcase className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <div className={`text-xs font-bold ${isLight ? 'text-cyan-900' : 'text-cyan-200'}`}>
                            Operations Co-ordinator
                          </div>
                          <div className={`text-[10px] leading-tight mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            Daily workflow, sees all specialists in dropdown, attendance & chat
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* Auto Create Specialist Roster Option (e.g. for Ms Reema) */}
                <div className={`mt-3 p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                  isLight ? 'bg-cyan-50/70 border-cyan-300' : 'bg-cyan-950/20 border-cyan-700/40'
                }`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div>
                      <div className={`text-xs font-bold ${isLight ? 'text-cyan-950' : 'text-white'}`}>
                        Auto-Create Specialist Schedule Roster & Portal
                      </div>
                      <div className={`text-[10px] leading-tight ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        Automatically adds this employee (e.g. Ms Reema) to "Selected Specialists" and sets up their roster
                      </div>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={autoCreateSpecialistRoster}
                      onChange={(e) => setAutoCreateSpecialistRoster(e.target.checked)}
                      className="w-4 h-4 rounded text-cyan-500 focus:ring-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Branch Assignment Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className={`block text-xs font-semibold uppercase tracking-wider ${
                    isLight ? 'text-slate-700' : 'text-slate-300'
                  }`}>
                    Assigned Campus Branch <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] font-mono font-bold text-cyan-400">
                    {accountBranch === 'johar' ? 'Johar Branch (Main)' : 'PECHS Campus'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAccountBranch('johar')}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                      accountBranch === 'johar'
                        ? isLight
                          ? 'bg-amber-50 border-amber-400 text-slate-900 shadow-sm ring-1 ring-amber-400'
                          : 'bg-amber-500/15 border-amber-500/80 text-white shadow-sm ring-1 ring-amber-400/50'
                        : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0">
                      <Star className="w-4 h-4 fill-amber-400" />
                    </div>
                    <div>
                      <div className={`text-xs font-bold ${isLight ? 'text-amber-900' : 'text-amber-200'}`}>
                        Johar Branch (Main Branch)
                      </div>
                      <div className={`text-[10px] leading-snug mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        Gulistan-e-Johar Campus & Head Office
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccountBranch('pechs')}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                      accountBranch === 'pechs'
                        ? isLight
                          ? 'bg-cyan-50 border-cyan-400 text-slate-900 shadow-sm ring-1 ring-cyan-400'
                          : 'bg-cyan-500/15 border-cyan-500/80 text-white shadow-sm ring-1 ring-cyan-400/50'
                        : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`text-xs font-bold ${isLight ? 'text-cyan-900' : 'text-cyan-200'}`}>
                        PECHS Branch Campus
                      </div>
                      <div className={`text-[10px] leading-snug mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        Block 2, PECHS Facility
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Basic Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Login Username / ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      accountType === 'admin'
                        ? 'e.g. director2'
                        : accountType === 'management'
                        ? 'e.g. coordinator1'
                        : 'e.g. ayesha_ot'
                    }
                    required
                    className={`w-full rounded-xl p-2.5 text-xs border focus:outline-none focus:border-indigo-500 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500'
                    }`}
                  />
                  <span className={`text-[10px] mt-1 block ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Employee will use this ID to log in
                  </span>
                </div>

                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Full Display Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (accountType === 'therapist' && !staffKey) {
                        setStaffKey(e.target.value.toUpperCase());
                      }
                    }}
                    placeholder={
                      accountType === 'admin'
                        ? 'e.g. Dr. Farhan Ali'
                        : accountType === 'management'
                        ? 'e.g. Sarah Khan (Co-ordinator)'
                        : 'e.g. Ms. Ayesha (OT)'
                    }
                    required
                    className={`w-full rounded-xl p-2.5 text-xs border focus:outline-none focus:border-indigo-500 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500'
                    }`}
                  />
                </div>
              </div>

              {/* Designation Title & Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Custom Designation / Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      accountType === 'admin'
                        ? 'Assistant Branch Manager'
                        : accountType === 'management'
                        ? 'Operations Co-ordinator / Front Desk'
                        : 'Senior Speech Therapist'
                    }
                    className={`w-full rounded-xl p-2.5 text-xs border focus:outline-none focus:border-indigo-500 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500'
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className={`text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      Password <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleGeneratePassword}
                      className="text-[11px] text-indigo-500 hover:text-indigo-600 underline font-medium cursor-pointer"
                    >
                      Generate Strong
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className={`absolute left-3 top-3 w-4 h-4 ${isLight ? 'text-slate-400' : 'text-slate-400'}`} />
                    <input
                      type={showPasswordInput ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter employee password"
                      required
                      className={`w-full rounded-xl pl-9 pr-9 py-2.5 text-xs font-mono border focus:outline-none focus:border-indigo-500 ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                          : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordInput(!showPasswordInput)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPasswordInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Department Unit (Free text + suggestion chips) */}
              <div className={`p-3.5 rounded-2xl border space-y-2 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
              }`}>
                <div className="flex items-center justify-between">
                  <label className={`block text-xs font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    Department Unit <span className={`font-normal ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>(Free text or click chip)</span>
                  </label>
                  <span className="text-[10px] text-indigo-500 font-mono">Custom write allowed</span>
                </div>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Type any department name freely..."
                  className={`w-full rounded-xl p-2.5 text-xs border focus:outline-none focus:border-indigo-500 ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-900 border-slate-700 text-white placeholder:text-slate-500'
                  }`}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {POPULAR_DEPARTMENTS.map((dept) => (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => setDepartment(dept)}
                      className={`text-[10px] px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                        department === dept
                          ? isLight
                            ? 'bg-indigo-100 border-indigo-300 text-indigo-800 font-bold'
                            : 'bg-indigo-600/30 border-indigo-400 text-indigo-200 font-bold'
                          : isLight
                          ? 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {dept}
                    </button>
                  ))}
                </div>
              </div>

              {/* Extra Shift / Schedule Fields */}
              {accountType === 'therapist' ? (
                <div className={`p-3.5 rounded-2xl border space-y-3 ${
                  isLight ? 'bg-emerald-50/60 border-emerald-200' : 'bg-slate-950/60 border-emerald-950/50'
                }`}>
                  <div className={`text-xs font-semibold flex items-center gap-1.5 ${
                    isLight ? 'text-emerald-800' : 'text-emerald-300'
                  }`}>
                    <User className="w-3.5 h-3.5 text-emerald-500" />
                    Therapist Roster Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                        Code Key (for schedule matrix)
                      </label>
                      <input
                        type="text"
                        value={staffKey}
                        onChange={(e) => setStaffKey(e.target.value.toUpperCase())}
                        placeholder="e.g. MS AYESHA"
                        className={`w-full rounded-lg p-2 text-xs font-mono uppercase border focus:outline-none focus:border-emerald-500 ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                            : 'bg-slate-900 border-slate-700 text-white placeholder:text-slate-500'
                        }`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                        Shift Timings
                      </label>
                      <input
                        type="text"
                        value={shift}
                        onChange={(e) => setShift(e.target.value)}
                        placeholder="12:30 PM TO 06:00 PM"
                        className={`w-full rounded-lg p-2 text-xs border focus:outline-none focus:border-emerald-500 ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                            : 'bg-slate-900 border-slate-700 text-white placeholder:text-slate-500'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className={`p-3.5 rounded-2xl border space-y-2 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                }`}>
                  <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                    Office / Working Shift Timings
                  </label>
                  <input
                    type="text"
                    value={shift}
                    onChange={(e) => setShift(e.target.value)}
                    placeholder="09:00 AM TO 05:00 PM or 12:30 PM TO 06:00 PM"
                    className={`w-full rounded-lg p-2 text-xs border focus:outline-none focus:border-indigo-500 ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-900 border-slate-700 text-white placeholder:text-slate-500'
                    }`}
                  />
                </div>
              )}

              {/* Feature Access Rights & Permissions Control (Mandated by Zohaib Anwar) */}
              <div className={`p-4 rounded-2xl border space-y-3 ${
                isLight ? 'bg-slate-50 border-indigo-200' : 'bg-slate-950/70 border-indigo-950/60'
              }`}>
                <div className="flex items-center justify-between">
                  <div className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    <ShieldCheck className="w-4 h-4 text-cyan-500" />
                    <span>Feature Rights & Options (Main Admin Zohaib Control)</span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${
                    isLight
                      ? 'text-cyan-800 bg-cyan-100 border-cyan-200'
                      : 'text-cyan-300 bg-cyan-950/70 border-cyan-800/40'
                  }`}>
                    Zohaib Anwar Rights
                  </span>
                </div>
                <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Select which portal options and features will be enabled for this account:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer select-none ${
                    isLight ? 'bg-white border-slate-200 hover:border-slate-300' : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}>
                    <input
                      type="checkbox"
                      checked={permAttendance}
                      onChange={(e) => setPermAttendance(e.target.checked)}
                      className="mt-0.5 rounded text-cyan-500 focus:ring-0"
                    />
                    <div>
                      <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>Staff Attendance ("My Attendance")</span>
                      <span className={`block text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>GPS geofenced check-in & logs</span>
                    </div>
                  </label>

                  <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer select-none ${
                    isLight ? 'bg-white border-slate-200 hover:border-slate-300' : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}>
                    <input
                      type="checkbox"
                      checked={permPatientAtt}
                      onChange={(e) => setPermPatientAtt(e.target.checked)}
                      className="mt-0.5 rounded text-cyan-500 focus:ring-0"
                    />
                    <div>
                      <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>Patient Attendance Register</span>
                      <span className={`block text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Daily patient presence register</span>
                    </div>
                  </label>

                  <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer select-none ${
                    isLight ? 'bg-white border-slate-200 hover:border-slate-300' : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}>
                    <input
                      type="checkbox"
                      checked={permMessages}
                      onChange={(e) => setPermMessages(e.target.checked)}
                      className="mt-0.5 rounded text-cyan-500 focus:ring-0"
                    />
                    <div>
                      <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>Live Staff Chat & Messages</span>
                      <span className={`block text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Direct questions to admin & broadcast</span>
                    </div>
                  </label>

                  <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer select-none ${
                    isLight ? 'bg-white border-slate-200 hover:border-slate-300' : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}>
                    <input
                      type="checkbox"
                      checked={permDocuments}
                      onChange={(e) => setPermDocuments(e.target.checked)}
                      className="mt-0.5 rounded text-cyan-500 focus:ring-0"
                    />
                    <div>
                      <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>Clinical Files & Docs Hub</span>
                      <span className={`block text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Upload reports & spreadsheets</span>
                    </div>
                  </label>

                  <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer select-none sm:col-span-2 ${
                    isLight ? 'bg-white border-slate-200 hover:border-slate-300' : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}>
                    <input
                      type="checkbox"
                      checked={permEditSchedule}
                      onChange={(e) => setPermEditSchedule(e.target.checked)}
                      className="mt-0.5 rounded text-cyan-500 focus:ring-0"
                    />
                    <div>
                      <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>Edit / Add Schedule Slots</span>
                      <span className={`block text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Allow modifying therapy session matrix</span>
                    </div>
                  </label>
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                  {formError}
                </div>
              )}

              <div className={`flex items-center justify-end gap-2 pt-3 border-t ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}>
                <button
                  type="button"
                  onClick={onClose}
                  className={`px-4 py-2 rounded-xl text-xs font-medium cursor-pointer transition-colors border ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-transparent'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/25 cursor-pointer flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    Create {accountType === 'admin' ? 'Admin' : accountType === 'management' ? 'Management Staff' : 'Clinical Therapist'} Account
                  </span>
                </button>
              </div>
            </form>
          ) : activeTab === 'directory' ? (
            <div className="space-y-4">
              {/* Branch Filter Tabs for Directory */}
              <div
                className={`flex items-center gap-1.5 p-1 rounded-2xl border ${
                  isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setDirectoryBranchFilter('all')}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    directoryBranchFilter === 'all'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All Campuses ({Object.keys(users || {}).length})
                </button>
                <button
                  type="button"
                  onClick={() => setDirectoryBranchFilter('johar')}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    directoryBranchFilter === 'johar'
                      ? isLight
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : isLight
                      ? 'text-slate-600 hover:text-amber-800'
                      : 'text-slate-400 hover:text-amber-300'
                  }`}
                >
                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  <span>Johar Branch</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDirectoryBranchFilter('pechs')}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    directoryBranchFilter === 'pechs'
                      ? isLight
                        ? 'bg-cyan-100 text-cyan-900 border border-cyan-300'
                        : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : isLight
                      ? 'text-slate-600 hover:text-cyan-800'
                      : 'text-slate-400 hover:text-cyan-300'
                  }`}
                >
                  <Building2 className="w-3 h-3 text-cyan-500" />
                  <span>PECHS Branch</span>
                </button>
              </div>

              {/* Directory Search */}
              <div className="relative">
                <Search className={`absolute left-3.5 top-3 w-4 h-4 ${isLight ? 'text-slate-400' : 'text-slate-400'}`} />
                <input
                  type="text"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Search accounts by username, name, or role..."
                  className={`w-full rounded-xl pl-10 pr-4 py-2 text-xs border focus:outline-none focus:border-indigo-500 ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500'
                  }`}
                />
              </div>

              {/* Accounts List */}
              <div className="space-y-2.5">
                {userList.map((user) => {
                  const isCurrentUser = Boolean(currentUser?.username && user.username === currentUser.username);
                  const isVisible = !!visiblePasswords[user.username];
                  const isEditingPass = editingPasswordUser === user.username;
                  const isAdmin = user.role === 'admin' || user.category === 'admin';
                  const isManagement = user.role === 'management' || user.category === 'management';

                  return (
                    <div
                      key={user.username}
                      className={`p-3.5 rounded-2xl border transition-all flex flex-col gap-3 ${
                        isLight
                          ? 'bg-slate-50/80 border-slate-200 hover:border-slate-300'
                          : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700/80'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        {/* User Info */}
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xs shrink-0 ${
                              isAdmin
                                ? isLight
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
                                : isManagement
                                ? isLight
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-amber-600/20 text-amber-300 border border-amber-500/30'
                                : isLight
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                            }`}
                          >
                            {user.avatarInitials ||
                              (user.name ? user.name.charAt(0).toUpperCase() : user.username ? user.username.charAt(0).toUpperCase() : 'U')}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`font-semibold text-xs truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                                {user.name || user.username || 'User'}
                              </span>
                              {isCurrentUser && (
                                <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                                  isLight
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-slate-800 text-indigo-300 border-indigo-500/30'
                                }`}>
                                  You
                                </span>
                              )}
                            </div>
                            <div className={`text-[11px] flex flex-wrap items-center gap-2 mt-0.5 ${
                              isLight ? 'text-slate-500' : 'text-slate-400'
                            }`}>
                              <span className={`font-mono ${isLight ? 'text-slate-700 font-semibold' : 'text-slate-300'}`}>ID: {user.username}</span>
                              <span>•</span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                                  isAdmin
                                    ? isLight
                                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                      : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                    : isManagement
                                    ? isLight
                                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                    : isLight
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                }`}
                              >
                                {isAdmin ? 'Admin' : isManagement ? 'Management' : 'Therapist'}: {user.title || user.customRoleName || user.role}
                              </span>
                              {user.dept && (
                                <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                  isLight
                                    ? 'text-slate-600 bg-white border-slate-200'
                                    : 'text-slate-400 bg-slate-900 border-slate-800'
                                }`}>
                                  {user.dept}
                                </span>
                              )}

                              {/* Branch Facility Badge */}
                              {(() => {
                                const uBranchId = normalizeBranchId(user.branch);
                                return (
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 border ${
                                      uBranchId === 'johar'
                                        ? isLight
                                          ? 'bg-amber-50 text-amber-800 border-amber-300'
                                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                        : isLight
                                        ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                                        : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                    }`}
                                  >
                                    {uBranchId === 'johar' ? (
                                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                    ) : (
                                      <Building2 className="w-2.5 h-2.5 text-cyan-400" />
                                    )}
                                    <span>{uBranchId === 'johar' ? 'Johar Branch' : 'PECHS Branch'}</span>
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                        </div>

                        {/* Credentials & Actions */}
                        <div className="flex items-center gap-2 self-end sm:self-center">
                          {/* Security check: If this is Main Admin Zohaib Anwar's account and viewer is NOT Zohaib */}
                          {(() => {
                            const isTargetZohaib = (user.username || '').toLowerCase() === 'zohaib' || (user.name || '').toLowerCase().includes('zohaib');
                            const isViewerZohaib = (currentUser?.username || '').toLowerCase() === 'zohaib' || (currentUser?.name || '').toLowerCase().includes('zohaib');

                            if (isTargetZohaib && !isViewerZohaib) {
                              return (
                                <div
                                  className={`flex items-center gap-2 border px-3 py-1.5 rounded-xl text-xs ${
                                    isLight
                                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                                      : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                                  }`}
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                  <span className="font-mono tracking-wider font-bold">••••••••••••</span>
                                  <span
                                    className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                                      isLight
                                        ? 'text-amber-900 bg-amber-200 border-amber-300'
                                        : 'text-amber-300 bg-amber-500/20 border-amber-500/30'
                                    }`}
                                  >
                                    Protected (Lead Admin Zohaib)
                                  </span>
                                </div>
                              );
                            }

                            if (isEditingPass) {
                              return (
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
                                    onClick={() => handleSaveEditedPassword(user.username)}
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
                              );
                            }

                            return (
                              <div
                                className={`flex items-center gap-1.5 border px-2.5 py-1.5 rounded-xl text-xs ${
                                  isLight ? 'bg-white border-slate-300 shadow-sm text-slate-800' : 'bg-slate-900/90 border-slate-800 text-slate-200'
                                }`}
                              >
                                <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Pass:</span>
                                <span className={`font-mono ${isLight ? 'text-slate-900 font-bold' : 'text-slate-200'}`}>
                                  {isVisible ? user.pass : '••••••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => togglePasswordVisibility(user.username)}
                                  title={isVisible ? 'Hide Password' : 'Show Password'}
                                  className={`p-1 cursor-pointer transition-colors ${isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'}`}
                                >
                                  {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copyCredentials(user.username, user.pass)}
                                  title="Copy ID & Password to give to employee"
                                  className="text-slate-500 hover:text-emerald-500 p-1 cursor-pointer"
                                >
                                  {copiedKey === user.username ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPasswordUser(user.username);
                                    setNewPasswordInput(user.pass || '');
                                  }}
                                  title="Change Password"
                                  className="text-slate-500 hover:text-indigo-500 p-1 text-[11px] underline cursor-pointer"
                                >
                                  Edit
                                </button>
                              </div>
                            );
                          })()}

                          {/* Edit Full Profile Button */}
                          {onOpenEditProfile && (() => {
                            const isTargetZohaib = (user.username || '').toLowerCase() === 'zohaib' || (user.name || '').toLowerCase().includes('zohaib');
                            const isViewerZohaib = (currentUser?.username || '').toLowerCase() === 'zohaib' || (currentUser?.name || '').toLowerCase().includes('zohaib');
                            if (isTargetZohaib && !isViewerZohaib) return null;

                            return (
                              <button
                                type="button"
                                onClick={() => onOpenEditProfile(user)}
                                title="Edit Profile, Department, Shift & Credentials"
                                className={`px-2.5 py-1.5 border rounded-xl transition-all flex items-center gap-1 text-[11px] font-bold cursor-pointer active:scale-95 shrink-0 ${
                                  isLight
                                    ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-300'
                                    : 'bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border-indigo-500/30'
                                }`}
                              >
                                <UserCog className="w-3.5 h-3.5 text-cyan-500" />
                                <span>Edit Profile</span>
                              </button>
                            );
                          })()}

                          {/* Delete User */}
                          {!isCurrentUser && (() => {
                            const isTargetZohaib = (user.username || '').toLowerCase() === 'zohaib' || (user.name || '').toLowerCase().includes('zohaib');
                            const isViewerZohaib = (currentUser?.username || '').toLowerCase() === 'zohaib' || (currentUser?.name || '').toLowerCase().includes('zohaib');
                            if (isTargetZohaib && !isViewerZohaib) return null;

                            if (inlineDeleteTarget === user.username) {
                              return (
                                <div
                                  className={`flex items-center gap-1.5 p-1 rounded-xl border shadow-lg animate-in fade-in shrink-0 ${
                                    isLight
                                      ? 'bg-rose-50 border-rose-300'
                                      : 'bg-rose-950/90 border-rose-500/60'
                                  }`}
                                >
                                  <span className={`text-[10px] font-bold px-1 ${isLight ? 'text-rose-800' : 'text-rose-300'}`}>
                                    Delete ID?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onDeleteUser && user.username) {
                                        onDeleteUser(user.username);
                                      }
                                      setInlineDeleteTarget(null);
                                    }}
                                    className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[10px] font-bold cursor-pointer transition-all active:scale-95"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setInlineDeleteTarget(null)}
                                    className={`px-1.5 py-1 text-[10px] cursor-pointer ${
                                      isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <button
                                type="button"
                                onClick={() => setInlineDeleteTarget(user.username)}
                                title={`Delete account '${user.username}'`}
                                className={`p-2 border rounded-xl transition-all cursor-pointer active:scale-95 shrink-0 ${
                                  isLight
                                    ? 'text-rose-600 hover:text-rose-800 hover:bg-rose-100 border-rose-300'
                                    : 'text-rose-400 hover:text-rose-200 hover:bg-rose-500/20 border-rose-500/30'
                                }`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Permissions row for Main Admin Zohaib Anwar control */}
                      {onUpdatePermissions && (
                        <div
                          className={`w-full mt-2 pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                            isLight ? 'border-slate-200' : 'border-slate-800/80'
                          }`}
                        >
                          <div className={`flex items-center gap-1.5 font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            <ShieldCheck className="w-3.5 h-3.5 text-cyan-500" />
                            <span>Rights (Admin Zohaib Control):</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {/* Attendance Toggle */}
                            <button
                              type="button"
                              onClick={() => {
                                const curr = user.permissions?.canAccessAttendance !== false;
                                onUpdatePermissions(user.username, {
                                  canAccessAttendance: !curr,
                                  canAccessPatientAttendance: user.permissions?.canAccessPatientAttendance !== false,
                                  canAccessMessages: user.permissions?.canAccessMessages !== false,
                                  canAccessDocuments: user.permissions?.canAccessDocuments !== false,
                                  canEditSchedule: !!user.permissions?.canEditSchedule,
                                });
                              }}
                              className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                user.permissions?.canAccessAttendance !== false
                                  ? isLight
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                                  : isLight
                                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                              }`}
                              title="Toggle Staff Attendance Option ('My Attendance') for this therapist"
                            >
                              {user.permissions?.canAccessAttendance !== false ? (
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <XCircle className="w-3 h-3 text-rose-500" />
                              )}
                              <span>Attendance: {user.permissions?.canAccessAttendance !== false ? 'ALLOWED' : 'REMOVED'}</span>
                            </button>

                            {/* Patient Attendance Toggle */}
                            <button
                              type="button"
                              onClick={() => {
                                const curr = user.permissions?.canAccessPatientAttendance !== false;
                                onUpdatePermissions(user.username, {
                                  canAccessAttendance: user.permissions?.canAccessAttendance !== false,
                                  canAccessPatientAttendance: !curr,
                                  canAccessMessages: user.permissions?.canAccessMessages !== false,
                                  canAccessDocuments: user.permissions?.canAccessDocuments !== false,
                                  canEditSchedule: !!user.permissions?.canEditSchedule,
                                });
                              }}
                              className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                user.permissions?.canAccessPatientAttendance !== false
                                  ? isLight
                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-800 hover:bg-indigo-100'
                                    : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/20'
                                  : isLight
                                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                              }`}
                              title="Toggle Patient Attendance Register for this user"
                            >
                              <span>Patients: {user.permissions?.canAccessPatientAttendance !== false ? 'ON' : 'OFF'}</span>
                            </button>

                            {/* Live Messages Toggle */}
                            <button
                              type="button"
                              onClick={() => {
                                const curr = user.permissions?.canAccessMessages !== false;
                                onUpdatePermissions(user.username, {
                                  canAccessAttendance: user.permissions?.canAccessAttendance !== false,
                                  canAccessPatientAttendance: user.permissions?.canAccessPatientAttendance !== false,
                                  canAccessMessages: !curr,
                                  canAccessDocuments: user.permissions?.canAccessDocuments !== false,
                                  canEditSchedule: !!user.permissions?.canEditSchedule,
                                });
                              }}
                              className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                user.permissions?.canAccessMessages !== false
                                  ? isLight
                                    ? 'bg-cyan-50 border-cyan-300 text-cyan-800 hover:bg-cyan-100'
                                    : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20'
                                  : isLight
                                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                              }`}
                              title="Toggle Live Chat & Direct Questions for this user"
                            >
                              <span>Chat: {user.permissions?.canAccessMessages !== false ? 'ON' : 'OFF'}</span>
                            </button>

                            {/* Documents Toggle */}
                            <button
                              type="button"
                              onClick={() => {
                                const curr = user.permissions?.canAccessDocuments !== false;
                                onUpdatePermissions(user.username, {
                                  canAccessAttendance: user.permissions?.canAccessAttendance !== false,
                                  canAccessPatientAttendance: user.permissions?.canAccessPatientAttendance !== false,
                                  canAccessMessages: user.permissions?.canAccessMessages !== false,
                                  canAccessDocuments: !curr,
                                  canEditSchedule: !!user.permissions?.canEditSchedule,
                                });
                              }}
                              className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                user.permissions?.canAccessDocuments !== false
                                  ? isLight
                                    ? 'bg-purple-50 border-purple-300 text-purple-800 hover:bg-purple-100'
                                    : 'bg-purple-500/10 border-purple-500/30 text-purple-300 hover:bg-purple-500/20'
                                  : isLight
                                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
                              }`}
                              title="Toggle Clinical Files & Uploads Hub for this user"
                            >
                              <span>Files: {user.permissions?.canAccessDocuments !== false ? 'ON' : 'OFF'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className={`flex items-center justify-between pb-2 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <div>
                  <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    Active Specialist Rosters ({Object.keys(schedules || {}).length})
                  </h4>
                  <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Manage and permanently remove therapists and specialists from Selected Specialists and schedules
                  </p>
                </div>
              </div>

              {Object.keys(schedules || {}).length === 0 ? (
                <div className={`p-8 text-center rounded-2xl border ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}>
                  No active specialist rosters found.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {Object.entries(schedules || {}).map(([key, sched]) => {
                    const therapist = sched as TherapistSchedule;
                    const isDeleting = deletingTherapistKey === key;
                    const canDelete = Object.keys(schedules || {}).length > 1;

                    return (
                      <div
                        key={key}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isLight
                            ? 'bg-slate-50/80 border-slate-200 hover:border-slate-300'
                            : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700/80'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xs shrink-0 ${
                            isLight
                              ? 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                              : 'bg-cyan-600/20 text-cyan-300 border border-cyan-500/30'
                          }`}>
                            <Users className="w-5 h-5 text-cyan-500" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`font-semibold text-xs truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                                {therapist?.title || key}
                              </span>
                              <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold border ${
                                isLight
                                  ? 'bg-cyan-100 text-cyan-800 border-cyan-200'
                                  : 'bg-cyan-950/60 text-cyan-300 border-cyan-800/40'
                              }`}>
                                KEY: {key}
                              </span>
                            </div>

                            <div className={`text-[11px] flex flex-wrap items-center gap-2 mt-1 ${
                              isLight ? 'text-slate-600' : 'text-slate-400'
                            }`}>
                              <span className={`font-medium ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                                Shift: {therapist?.shift || '12:30 PM - 06:00 PM'}
                              </span>
                              <span>•</span>
                              <span>{therapist?.department || 'Clinical Department'}</span>
                              <span>•</span>
                              <span>{therapist?.branch?.includes('Johar') ? 'Johar Branch' : 'PECHS Branch'}</span>
                              <span>•</span>
                              <span
                                className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                                  isLight ? 'bg-slate-200 text-slate-800' : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {therapist?.slots?.length || 0} Slots
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Delete / Remove Action */}
                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          {isDeleting ? (
                            <div
                              className={`flex items-center gap-1.5 p-1 rounded-xl border shadow-lg animate-in fade-in ${
                                isLight ? 'bg-rose-50 border-rose-300' : 'bg-rose-950/90 border-rose-500/60'
                              }`}
                            >
                              <span className={`text-[10px] font-bold px-1 ${isLight ? 'text-rose-800' : 'text-rose-300'}`}>
                                Remove Roster?
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (onDeleteTherapist) {
                                    onDeleteTherapist(key);
                                  }
                                  setDeletingTherapistKey(null);
                                }}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[10px] font-bold cursor-pointer transition-all active:scale-95"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTherapistKey(null)}
                                className={`px-2 py-1 text-[10px] cursor-pointer ${
                                  isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (!canDelete) return;
                                setDeletingTherapistKey(key);
                              }}
                              disabled={!canDelete}
                              title={canDelete ? `Permanently remove specialist '${therapist?.title || key}'` : 'Cannot remove the only specialist'}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                canDelete
                                  ? isLight
                                    ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 active:scale-95'
                                    : 'border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 active:scale-95'
                                  : isLight
                                  ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                                  : 'border-slate-800 bg-slate-900 text-slate-600 cursor-not-allowed opacity-50'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove Specialist</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
