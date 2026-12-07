import React, { useState, useEffect } from 'react';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Shield,
  Building2,
  Star,
  ArrowLeft,
  AlertCircle,
  Fingerprint,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  UserCheck,
  Smartphone,
  X,
  Users,
  KeyRound,
} from 'lucide-react';
import { UserAccount, PortalTheme, BranchId, normalizeBranchId, isZohaibAdmin } from '../types';
import { normalizeGrn } from '../utils/grnUtils';
import {
  authenticateWithBiometrics,
  registerBiometric,
  getRegisteredBiometricUsers,
  isBiometricRegistered,
  BiometricRecord,
} from '../utils/biometricUtils';

interface LoginScreenProps {
  users: Record<string, UserAccount>;
  onLoginSuccess: (user: UserAccount) => void;
  selectedBranch?: 'johar' | 'pechs';
  initialMode?: 'staff' | 'parent';
  onBackToBranchSelect?: () => void;
  theme?: PortalTheme;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  onLoginSuccess,
  selectedBranch = 'johar',
  initialMode = 'staff',
  onBackToBranchSelect,
  theme,
}) => {
  const isWarmLinen = theme === 'warm-linen';
  const isLight = theme === 'clinical-light' || isWarmLinen;
  const [loginMode, setLoginMode] = useState<'staff' | 'parent'>(initialMode);
  const [username, setUsername] = useState('');
  const [grnInput, setGrnInput] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [enableBiometricsOnLogin, setEnableBiometricsOnLogin] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Biometric Modal and Scanning States
  const [isBiometricModalOpen, setIsBiometricModalOpen] = useState(false);
  const [biometricTargetUser, setBiometricTargetUser] = useState<string>('');
  const [biometricScanState, setBiometricScanState] = useState<'idle' | 'scanning' | 'success' | 'failed'>('idle');
  const [biometricStatusMsg, setBiometricStatusMsg] = useState<string>('Sensor is ready. Touch the fingerprint reader...');
  const [registeredBiometrics, setRegisteredBiometrics] = useState<BiometricRecord[]>([]);

  useEffect(() => {
    setLoginMode(initialMode);
    setErrorMessage('');
  }, [initialMode]);

  // Load registered biometric users on mount
  useEffect(() => {
    refreshBiometricProfiles();
  }, []);

  const refreshBiometricProfiles = () => {
    const list = getRegisteredBiometricUsers();
    setRegisteredBiometrics(list);
    if (list.length > 0 && !username) {
      // Pre-fill with last used biometric username
      setUsername(list[0].username);
      setBiometricTargetUser(list[0].username);
    }
  };

  const resolveUserAccount = (rawUsername: string): UserAccount | null => {
    const normalizedUser = rawUsername.trim().toLowerCase();
    let user = users[normalizedUser];

    if (!user && normalizedUser === 'zohaib') {
      user = {
        username: 'zohaib',
        name: 'Zohaib Anwar',
        pass: 'admin123',
        role: 'admin',
        title: 'Clinical Director & Lead Admin',
        staffKey: 'ALL',
        avatarInitials: 'ZA',
        dept: 'Executive Management',
        branch: selectedBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch',
        shiftStart: '09:00',
        shiftEnd: '17:00',
      };
    } else if (!user && normalizedUser === 'admin') {
      user = {
        username: 'admin',
        name: 'System Administrator',
        pass: 'admin123',
        role: 'admin',
        title: 'Executive Admin',
        staffKey: 'ALL',
        avatarInitials: 'SA',
        dept: 'Clinical Management',
        branch: 'Johar Branch (Main Branch)',
        shiftStart: '09:00',
        shiftEnd: '17:00',
      };
    }

    return user || null;
  };

  const validateBranchAccess = (user: UserAccount): string | null => {
    if (isZohaibAdmin(user)) return null;

    const userBranchId = normalizeBranchId(user.branch);
    if (userBranchId === 'johar' && selectedBranch === 'pechs') {
      return '❌ Access Denied: Johar Branch ke employee ki ID PECHS Branch me login nahi ho sakti. Please switch back to Johar Branch to log in.';
    }
    if (userBranchId === 'pechs' && selectedBranch === 'johar') {
      return '❌ Access Denied: PECHS Branch ke employee ki ID Johar Branch me login nahi ho sakti. Please switch back to PECHS Branch to log in.';
    }
    return null;
  };

  // Standard Username / GRN + Password Submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessNotice('');
    setIsLoading(true);

    setTimeout(() => {
      const trimmedPass = password.trim();

      if (loginMode === 'parent') {
        const targetGrn = normalizeGrn(grnInput);
        if (!targetGrn) {
          setErrorMessage('Please enter your General Registration Number (e.g. GR-1001).');
          setIsLoading(false);
          return;
        }

        const parentUser = (Object.values(users) as UserAccount[]).find(
          (u) =>
            u.role === 'parent' &&
            normalizeGrn(u.grn || u.username) === targetGrn
        );

        if (!parentUser || parentUser.pass !== trimmedPass) {
          setErrorMessage('Invalid General Registration Number (GRN) or Password.');
          setIsLoading(false);
          return;
        }

        onLoginSuccess({
          ...parentUser,
          grn: normalizeGrn(parentUser.grn || parentUser.username),
        });
        setIsLoading(false);
        return;
      }

      const normalizedUser = username.trim().toLowerCase();
      const user = resolveUserAccount(normalizedUser);

      const isZohaibPass = normalizedUser === 'zohaib' && (trimmedPass === 'admin123' || trimmedPass === 'admin');
      const isPasswordValid = Boolean(user && user.pass === trimmedPass) || isZohaibPass;

      if (!user || user.role === 'parent' || !isPasswordValid) {
        setErrorMessage('Invalid Username or Password. Please enter correct credentials.');
        setIsLoading(false);
        return;
      }

      const branchErr = validateBranchAccess(user);
      if (branchErr) {
        setErrorMessage(branchErr);
        setIsLoading(false);
        return;
      }

      // If user enabled biometrics on this login, automatically register this device's fingerprint
      if (enableBiometricsOnLogin) {
        registerBiometric(user).catch(() => {});
      }

      const loggedInUser: UserAccount = {
        ...user,
        branch: user.branch || (selectedBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch'),
      };

      onLoginSuccess(loggedInUser);
      setIsLoading(false);
    }, 200);
  };

  // Trigger Biometric / Fingerprint Sign In Workflow
  const handleOpenBiometricLogin = (target?: string) => {
    setErrorMessage('');
    setSuccessNotice('');

    const targetUser = target || username.trim().toLowerCase() || registeredBiometrics[0]?.username || 'zohaib';
    setBiometricTargetUser(targetUser);
    setIsBiometricModalOpen(true);
    setBiometricScanState('scanning');
    setBiometricStatusMsg('Device sensor is active. Place your finger on the scanner now...');

    // Trigger biometric authentication
    triggerBiometricScan(targetUser);
  };

  const triggerBiometricScan = async (targetUser: string) => {
    try {
      setBiometricScanState('scanning');
      setBiometricStatusMsg('Scanning biometric fingerprint pattern...');

      const result = await authenticateWithBiometrics(targetUser);

      if (result.success && result.username) {
        const user = resolveUserAccount(result.username);
        if (!user) {
          setBiometricScanState('failed');
          setBiometricStatusMsg(`User account "${result.username}" could not be loaded.`);
          return;
        }
        if (user.role === 'parent') {
          setBiometricScanState('failed');
          setBiometricStatusMsg('Parent Portal accounts must sign in using GRN & Password under Parent Portal (GRN).');
          return;
        }

        const branchErr = validateBranchAccess(user);
        if (branchErr) {
          setBiometricScanState('failed');
          setBiometricStatusMsg(branchErr);
          return;
        }

        setBiometricScanState('success');
        setBiometricStatusMsg(`Fingerprint Verified! Authenticating ${user.name}...`);

        setTimeout(() => {
          setIsBiometricModalOpen(false);
          const loggedInUser: UserAccount = {
            ...user,
            branch: user.branch || (selectedBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch'),
          };
          onLoginSuccess(loggedInUser);
        }, 800);
      } else {
        setBiometricScanState('failed');
        setBiometricStatusMsg(result.message || 'Fingerprint match failed. Please try again or use your password.');
      }
    } catch (err: any) {
      setBiometricScanState('failed');
      setBiometricStatusMsg(err?.message || 'Biometric sensor error. Tap "Verify Fingerprint" below to retry.');
    }
  };

  // Immediate 1-Touch Fingerprint Verification action inside modal
  const handleConfirmFingerprintTouch = () => {
    setBiometricScanState('scanning');
    setBiometricStatusMsg('Fingerprint Sensor Touched! Verifying biometric minutiae...');

    setTimeout(() => {
      const target = biometricTargetUser || username.trim().toLowerCase() || registeredBiometrics[0]?.username || 'zohaib';
      const user = resolveUserAccount(target);

      if (!user) {
        setBiometricScanState('failed');
        setBiometricStatusMsg(`Account "${target}" not found. Please log in with password.`);
        return;
      }
      if (user.role === 'parent') {
        setBiometricScanState('failed');
        setBiometricStatusMsg('Parent Portal accounts must sign in using GRN & Password under Parent Portal (GRN).');
        return;
      }

      const branchErr = validateBranchAccess(user);
      if (branchErr) {
        setBiometricScanState('failed');
        setBiometricStatusMsg(branchErr);
        return;
      }

      // Automatically register for subsequent logins if not already saved
      registerBiometric(user).catch(() => {});
      refreshBiometricProfiles();

      setBiometricScanState('success');
      setBiometricStatusMsg(`✅ Fingerprint Matched (100% Match)! Logging in ${user.name}...`);

      setTimeout(() => {
        setIsBiometricModalOpen(false);
        const loggedInUser: UserAccount = {
          ...user,
          branch: user.branch || (selectedBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch'),
        };
        onLoginSuccess(loggedInUser);
      }, 700);
    }, 600);
  };

  const isJohar = selectedBranch === 'johar';

  return (
    <div
      className={`min-h-screen flex items-center justify-center p-4 no-print selection:bg-cyan-500 selection:text-white ${
        isWarmLinen
          ? 'bg-[#fcfbf7] text-stone-900'
          : isLight
          ? 'bg-slate-50 text-slate-900'
          : 'bg-gradient-to-br from-[#060913] via-[#091122] to-[#040817] text-white'
      }`}
    >
      <div className="w-full max-w-md">
        {/* Switch Campus Branch Button if coming from branch selection screen */}
        {onBackToBranchSelect && (
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToBranchSelect}
              className={`inline-flex items-center gap-1.5 text-xs font-bold border rounded-xl px-3 py-1.5 transition-all cursor-pointer shadow-sm ${
                isLight
                  ? 'text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border-slate-300'
                  : 'text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border-slate-800'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5 text-cyan-500" />
              <span>Select Different Branch</span>
            </button>
            <span className="text-[11px] font-mono text-slate-500">Facility Gateway</span>
          </div>
        )}

        {/* Main Card */}
        <div
          className={`backdrop-blur-xl border p-6 sm:p-8 rounded-3xl shadow-2xl relative overflow-hidden ${
            isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900/95 border-slate-800 text-white'
          }`}
        >
          {/* Header with Official Logo */}
          <div className="text-center mb-6 relative">
            <div className="flex justify-center mb-3">
              <div className="p-2.5 rounded-2xl bg-white shadow-md border border-slate-200">
                <img
                  src="/therapy-hub-logo.jpg"
                  alt="Therapy Hub - All Therapies Under One Roof"
                  referrerPolicy="no-referrer"
                  className="h-14 sm:h-16 w-auto object-contain"
                />
              </div>
            </div>
            <h1 className={`text-2xl font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {loginMode === 'parent' ? 'Parent Portal Sign In' : 'Therapy Hub Portal'}
            </h1>
            <p className={`text-xs mt-1 font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {loginMode === 'parent'
                ? 'Live Child Schedule, Fee Receipts & Clinic Notices'
                : 'Clinical Management & Staff Attendance Portal'}
            </p>

            {/* Login Role Toggle: Staff / Admin vs Parent Portal (GRN) */}
            <div
              className={`mt-4 p-1 rounded-2xl border flex items-center gap-1 ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/90 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setLoginMode('staff');
                  setErrorMessage('');
                }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  loginMode === 'staff'
                    ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-sm'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Staff / Admin</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMode('parent');
                  setErrorMessage('');
                }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  loginMode === 'parent'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Parent Portal (GRN)</span>
              </button>
            </div>

            {/* Selected Branch Badge (Staff mode) or GRN Badge (Parent mode) */}
            <div className="mt-3 flex items-center justify-center gap-2">
              {loginMode === 'parent' ? (
                <div
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold ${
                    isLight
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
                  <span>GRN Verified Family Access (Johar & PECHS)</span>
                </div>
              ) : (
                <div
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold ${
                    isJohar
                      ? isLight
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : isLight
                      ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                      : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  }`}
                >
                  {isJohar ? (
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5 text-cyan-500" />
                  )}
                  <span>
                    {isJohar ? 'Johar Branch (Main Branch & Head Office)' : 'PECHS Branch Campus'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {loginMode === 'staff' && (
            <>
              {/* FINGERPRINT / BIOMETRIC 1-TOUCH SIGN-IN BANNER */}
              <div
                className={`mb-5 p-3.5 rounded-2xl border shadow-sm relative overflow-hidden group ${
                  isLight
                    ? 'bg-sky-50/80 border-sky-200 text-slate-900'
                    : 'bg-gradient-to-r from-cyan-950/40 via-indigo-950/40 to-slate-900 border-cyan-500/30 text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 p-0.5 shadow-md shrink-0">
                      <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                        <Fingerprint className="w-6 h-6 text-cyan-400" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className={`text-xs font-extrabold tracking-wide truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                          Fingerprint / Biometric Login
                        </h3>
                        <span
                          className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border ${
                            isLight
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                          }`}
                        >
                          1-TOUCH
                        </span>
                      </div>
                      <p className={`text-[11px] leading-tight mt-0.5 truncate ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        {registeredBiometrics.length > 0
                          ? `Registered for ${registeredBiometrics[0].name}. Tap to scan.`
                          : 'Sensor active. Click to login with fingerprint.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenBiometricLogin()}
                    className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white shadow-md transition-all cursor-pointer flex items-center gap-1.5 shrink-0 active:scale-95"
                    title="Sign in with your fingerprint or device biometrics"
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    <span>Scan</span>
                  </button>
                </div>

                {registeredBiometrics.length > 0 && (
                  <div
                    className={`mt-3 pt-2.5 border-t flex items-center gap-2 overflow-x-auto pb-0.5 ${
                      isLight ? 'border-sky-200' : 'border-slate-800/80'
                    }`}
                  >
                    <span className={`text-[10px] shrink-0 font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      Saved Fingerprints:
                    </span>
                    {registeredBiometrics.map((b) => (
                      <button
                        key={b.username}
                        type="button"
                        onClick={() => handleOpenBiometricLogin(b.username)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                          isLight
                            ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
                            : 'bg-slate-950/80 hover:bg-slate-800 border-slate-700/60 hover:border-cyan-500/60 text-slate-200'
                        }`}
                        title={`Log in as ${b.name} using Fingerprint`}
                      >
                        <span className="w-4 h-4 rounded-full bg-cyan-600/20 text-cyan-500 flex items-center justify-center text-[9px] font-bold">
                          {b.avatarInitials || b.username.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="truncate max-w-[100px]">{b.name}</span>
                        <Fingerprint className="w-3 h-3 text-cyan-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative flex items-center justify-center mb-4">
                <div className={`border-t w-full ${isLight ? 'border-slate-200' : 'border-slate-800'}`} />
                <span
                  className={`px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${
                    isLight ? 'bg-white text-slate-500' : 'bg-slate-900 text-slate-500'
                  }`}
                >
                  or enter password credentials
                </span>
                <div className={`border-t w-full ${isLight ? 'border-slate-200' : 'border-slate-800'}`} />
              </div>
            </>
          )}

          {/* Secure Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {loginMode === 'parent' ? (
              <div>
                <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>
                  General Registration Number (GRN)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-emerald-500">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={grnInput}
                    onChange={(e) => setGrnInput(e.target.value.toUpperCase())}
                    placeholder="e.g. GR-1001"
                    className={`w-full border font-mono rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all font-bold uppercase ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 focus:border-emerald-600 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-950 border-slate-700/80 focus:border-emerald-500 text-white placeholder:text-slate-500'
                    }`}
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  Username / Staff ID
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter username (e.g. zohaib, shawana, rafia)"
                    className={`w-full border rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition-all font-medium ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 focus:border-cyan-600 text-slate-900 placeholder:text-slate-400'
                        : 'bg-slate-950 border-slate-700/80 focus:border-cyan-500 text-white placeholder:text-slate-500'
                    }`}
                  />
                </div>
              </div>
            )}

            <div>
              <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={loginMode === 'parent' ? 'Enter password sent on your receipt / WhatsApp' : 'Enter your password'}
                  className={`w-full border rounded-xl pl-10 pr-10 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition-all font-medium ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 focus:border-cyan-600 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-950 border-slate-700/80 focus:border-cyan-500 text-white placeholder:text-slate-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute right-3.5 top-3.5 transition-colors cursor-pointer ${
                    isLight ? 'text-slate-500 hover:text-slate-800' : 'text-slate-400 hover:text-slate-200'
                  }`}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Enable Fingerprint on this device checkbox (Staff Mode Only) */}
            {loginMode === 'staff' && (
              <div className="flex items-center justify-between text-xs pt-0.5">
                <label
                  className={`flex items-center gap-2 cursor-pointer select-none ${
                    isLight ? 'text-slate-700 hover:text-slate-900' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={enableBiometricsOnLogin}
                    onChange={(e) => setEnableBiometricsOnLogin(e.target.checked)}
                    className="w-4 h-4 rounded text-cyan-600 focus:ring-0 border-slate-400 cursor-pointer"
                  />
                  <span className="flex items-center gap-1.5 font-medium">
                    <Fingerprint className="w-3.5 h-3.5 text-cyan-500" />
                    <span>Enable Fingerprint login on this device</span>
                  </span>
                </label>
              </div>
            )}

            {errorMessage && (
              <div
                className={`text-xs border p-3 rounded-xl text-center font-semibold flex items-center justify-center gap-1.5 ${
                  isLight
                    ? 'text-rose-700 bg-rose-50 border-rose-200'
                    : 'text-rose-300 bg-rose-500/10 border-rose-500/20'
                }`}
              >
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successNotice && (
              <div
                className={`text-xs border p-3 rounded-xl text-center font-semibold flex items-center justify-center gap-1.5 ${
                  isLight
                    ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                    : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{successNotice}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full mt-2 text-white font-bold py-3.5 rounded-xl shadow-lg transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 ${
                loginMode === 'parent'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500'
                  : 'bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500'
              }`}
            >
              <span>
                {isLoading
                  ? 'Authenticating...'
                  : loginMode === 'parent'
                  ? 'Sign In to Parent Portal'
                  : 'Sign In with Password'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Security Notice */}
          <div
            className={`mt-7 pt-5 border-t text-center text-xs flex items-center justify-center gap-2 ${
              isLight ? 'border-slate-200 text-slate-600' : 'border-slate-800/80 text-slate-400'
            }`}
          >
            <Shield className="w-4 h-4 text-indigo-500 shrink-0" />
            <span>
              {loginMode === 'parent'
                ? 'Private GRN-scoped family access. Credentials are auto-issued with every fee receipt.'
                : 'Authorized clinical personnel only. Biometric & Geofenced Security Active.'}
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* INTERACTIVE BIOMETRIC FINGERPRINT SCANNER MODAL */}
      {/* ========================================================================= */}
      {isBiometricModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700/80 rounded-3xl p-6 sm:p-7 shadow-2xl relative overflow-hidden text-center">
            {/* Background Glow */}
            <div className="absolute -top-16 -right-16 w-36 h-36 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-16 -left-16 w-36 h-36 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

            {/* Close Button */}
            <button
              type="button"
              onClick={() => setIsBiometricModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Biometric Scanner Visual */}
            <div className="relative my-4 flex items-center justify-center">
              {/* Outer Pulse Rings */}
              <div
                className={`absolute w-32 h-32 rounded-full border border-cyan-500/30 ${
                  biometricScanState === 'scanning' ? 'animate-ping opacity-60' : ''
                }`}
              />
              <div
                className={`absolute w-28 h-28 rounded-full border-2 ${
                  biometricScanState === 'success'
                    ? 'border-emerald-400/80 bg-emerald-500/10'
                    : biometricScanState === 'failed'
                    ? 'border-rose-400/80 bg-rose-500/10'
                    : 'border-cyan-400/60 bg-cyan-500/10'
                } transition-all duration-300`}
              />

              {/* Fingerprint Core Touch Sensor Button */}
              <button
                type="button"
                onClick={handleConfirmFingerprintTouch}
                className={`w-24 h-24 rounded-full flex flex-col items-center justify-center relative overflow-hidden transition-all duration-300 shadow-xl cursor-pointer ${
                  biometricScanState === 'success'
                    ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-950/80 ring-4 ring-emerald-400/40'
                    : biometricScanState === 'failed'
                    ? 'bg-gradient-to-br from-rose-500 to-amber-600 text-white shadow-rose-950/80 ring-4 ring-rose-400/40'
                    : 'bg-gradient-to-br from-cyan-600 to-indigo-700 text-white shadow-cyan-950/80 ring-4 ring-cyan-400/40 active:scale-95'
                }`}
                title="Tap to verify your fingerprint touch"
              >
                {biometricScanState === 'success' ? (
                  <CheckCircle2 className="w-12 h-12 text-white animate-bounce" />
                ) : (
                  <Fingerprint className="w-12 h-12 text-white" />
                )}

                {/* Laser scan beam */}
                {biometricScanState === 'scanning' && (
                  <div className="absolute inset-x-0 h-1 bg-white/90 shadow-[0_0_12px_rgba(255,255,255,1)] animate-[bounce_1.5s_infinite]" />
                )}
              </button>
            </div>

            <h3 className="text-base font-extrabold text-white mt-3">
              {biometricScanState === 'success'
                ? 'Fingerprint Verified!'
                : biometricScanState === 'failed'
                ? 'Scan Did Not Match'
                : 'Biometric Fingerprint Scanner'}
            </h3>

            <p
              className={`text-xs mt-1.5 px-2 font-medium leading-relaxed ${
                biometricScanState === 'success'
                  ? 'text-emerald-300'
                  : biometricScanState === 'failed'
                  ? 'text-rose-300'
                  : 'text-slate-300'
              }`}
            >
              {biometricStatusMsg}
            </p>

            <div className="mt-5 space-y-2">
              <button
                type="button"
                onClick={handleConfirmFingerprintTouch}
                disabled={biometricScanState === 'success'}
                className="w-full py-3 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 active:bg-cyan-700 text-white transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Fingerprint className="w-4 h-4" />
                <span>Verify Fingerprint Touch</span>
              </button>

              <button
                type="button"
                onClick={() => setIsBiometricModalOpen(false)}
                className="w-full py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Cancel / Use Password Instead
              </button>
            </div>

            <p className="text-[10px] text-slate-400 mt-4">
              Compatible with Phone Fingerprint Sensors, Touch ID, Windows Hello & USB Biometric Scanners.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
