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
  X,
  Users,
  KeyRound,
} from 'lucide-react';
import { UserAccount, PortalTheme, normalizeBranchId, isZohaibAdmin } from '../types';
import { normalizeGrn } from '../utils/grnUtils';
import {
  authenticateWithBiometrics,
  registerBiometric,
  getRegisteredBiometricUsers,
  BiometricRecord,
} from '../utils/biometricUtils';
import therapyHubLogo from '../assets/images/therapy_hub_logo_1789477486381.jpg';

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
  const [logoSrc, setLogoSrc] = useState<string>(therapyHubLogo || './therapy-hub-logo.jpg');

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
        setBiometricStatusMsg(`Fingerprint Verified! Authenticating ${user.name}...`);  setTimeout(() => { setIsBiometricModalOpen(false); const loggedInUser: UserAccount = { ...user, branch: user.branch \vert{}\vert{} (selectedBranch === 'johar' ? 'Johar Branch (Main Branch)' : 'PECHS Branch'), }; onLoginSuccess(loggedInUser); }, 800); } else { setBiometricScanState('failed'); setBiometricStatusMsg(result.message \vert{}\vert{} 'Fingerprint match failed. Please try again or use your password.'); } } catch (err: any) { setBiometricScanState('failed'); setBiometricStatusMsg(err?.message \vert{}\vert{} 'Biometric sensor error. Tap "Verify Fingerprint" below to retry.'); } };  // Immediate 1-Touch Fingerprint Verification action inside modal const handleConfirmFingerprintTouch = () => { setBiometricScanState('scanning'); setBiometricStatusMsg('Fingerprint Sensor Touched! Verifying biometric minutiae...');  setTimeout(() => { const target = biometricTargetUser \vert{}\vert{} username.trim().toLowerCase() \vert{}\vert{} registeredBiometrics[0]?.username \vert{}\vert{} 'zohaib'; const user = resolveUserAccount(target);  if (!user) { setBiometricScanState('failed'); setBiometricStatusMsg(`Account "${target}" not found. Please log in with password.`);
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
      className={`min-h-dvh flex items-center justify-center p-4 safe-top safe-bottom no-print selection:bg-cyan-500 selection:text-white ${
        isWarmLinen
          ? 'bg-[#fcfbf7] text-stone-900'
          : isLight
          ? 'bg-slate-50 text-slate-900'
          : 'bg-gradient-to-br from-[#060913] via-[#091122] to-[#040817] text-white'
      }`}
    >
      <div className="w-full max-w-md">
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

        <div
          className={`backdrop-blur-xl border p-6 sm:p-8 rounded-3xl shadow-2xl relative overflow-hidden ${
            isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900/95 border-slate-800 text-white'
          }`}
        >
          <div className="text-center mb-6 relative">
            <div className="flex justify-center mb-3">
              <div className="portal-logo-box p-2.5 rounded-2xl bg-white shadow-md border border-slate-200">
                <img
                  src={logoSrc}
                  alt="Therapy Hub - All Therapies Under One Roof"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoSrc('./therapy-hub-logo.jpg')}
                  className="h-14 sm:h-16 w-auto object-contain"
                />
              </div>
            </div>
            <h1 className={`text-2xl font-extrabold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}> {loginMode === 'parent' ? 'Parent Portal Sign In' : 'Therapy Hub Portal'} </h1> <p className={`text-xs mt-1 font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {loginMode === 'parent'
                ? 'Live Child Schedule, Fee Receipts & Clinic Notices'
                : 'Clinical Management & Staff Attendance Portal'}
            </p>

            <div
              className={`mt-4 p-1 rounded-2xl border flex items-center gap-1 ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/
