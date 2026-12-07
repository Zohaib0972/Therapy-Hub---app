import React, { useState, useEffect, useMemo } from 'react';
import {
  MapPin,
  Clock,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Users,
  Building2,
  Sliders,
  UserPlus,
  Search,
  Filter,
  Download,
  Trash2,
  Crosshair,
  Save,
  LogIn,
  LogOut,
  Calendar,
  Sparkles,
  Compass,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Printer,
  Briefcase,
  Lock,
  RefreshCw,
  Edit3,
  AlertCircle,
  CheckCheck,
  Fingerprint,
  Bell,
  Maximize2,
  Minimize2,
  Radio,
  Activity,
  Info,
  Navigation,
  CloudOff,
} from 'lucide-react';
import { UserAccount, PortalTheme, GeofenceConfig, AttendanceLog, AttendanceCorrectionRequest, BranchId, isZohaibAdmin } from '../types';
import { DEFAULT_GEOFENCE_CONFIG, INITIAL_ATTENDANCE_LOGS, JOHAR_GEOFENCE_CONFIG, PECHS_GEOFENCE_CONFIG } from '../data/initialData';
import { loadFromStorage, saveToStorage } from '../utils/scheduleUtils';
import {
  initRealtimeSync,
  isOnlineNow,
  onSyncFlushCompleted,
  syncStaffAttendanceMutation,
} from '../utils/realtimeSync';
import {
  OFFLINE_COLLECTION_KEYS,
  generateUUID,
  getPendingRecordIdsSnapshot,
  loadOfflineCollection,
  mergeAttendanceLogs,
  saveOfflineCollection,
} from '../utils/offlineStorage';
import { AttendanceCorrectionModal } from './AttendanceCorrectionModal';
import { isBiometricRegistered, authenticateWithBiometrics } from '../utils/biometricUtils';

interface AttendancePortalProps {
  currentUser: UserAccount;
  users: Record<string, UserAccount>;
  onAddUser: (user: UserAccount) => void;
  onDeleteUser: (userId: string) => void;
  theme: PortalTheme;
  activeBranch?: BranchId;
  onLogout?: () => void;
  onRequestConfirm: (title: string, msg: string, onConfirm: () => void) => void;
  onShowToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

// Haversine Distance Formula (Meters)
function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export const AttendancePortal: React.FC<AttendancePortalProps> = ({
  currentUser,
  users,
  onAddUser,
  onDeleteUser,
  theme,
  activeBranch,
  onLogout,
  onRequestConfirm,
  onShowToast,
}) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.category === 'admin';

  // Branch isolation: determine branch for geofence and display
  const effectiveBranch = activeBranch || (currentUser.branch?.toLowerCase().includes('pechs') ? 'pechs' : 'johar');
  const targetBranchGeofence = effectiveBranch === 'pechs' ? PECHS_GEOFENCE_CONFIG : JOHAR_GEOFENCE_CONFIG;

  // 1. Persistent Data - strictly sync with active branch geofence
  const [officeConfig, setOfficeConfig] = useState<GeofenceConfig>(() => targetBranchGeofence);

  // Automatically update geofence coordinates whenever effectiveBranch changes
  useEffect(() => {
    const config = effectiveBranch === 'pechs' ? PECHS_GEOFENCE_CONFIG : JOHAR_GEOFENCE_CONFIG;
    setOfficeConfig(config);
    saveToStorage('geofence_config_v2', config);
    setCfgLat(config.lat.toString());
    setCfgLng(config.lng.toString());
    setCfgRadius(config.radius.toString());
  }, [effectiveBranch]);

  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>(() =>
    loadFromStorage('geofence_logs_v2', INITIAL_ATTENDANCE_LOGS)
  );

  useEffect(() => {
    saveOfflineCollection(OFFLINE_COLLECTION_KEYS.GEOFENCE_CONFIG, officeConfig).catch(() => {});
  }, [officeConfig]);

  // Hydrate Staff Attendance from IndexedDB on mount & merge safely
  useEffect(() => {
    let mounted = true;
    loadOfflineCollection<AttendanceLog[]>(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, INITIAL_ATTENDANCE_LOGS).then(
      (idbLogs) => {
        if (!mounted || !Array.isArray(idbLogs) || idbLogs.length === 0) return;
        setAttendanceLogs((prev) => mergeAttendanceLogs(prev, idbLogs, getPendingRecordIdsSnapshot()));
      }
    );
    return () => {
      mounted = false;
    };
  }, []);

  // Subscribe to multi-device real-time attendance sync & queue flush completions
  useEffect(() => {
    const unsubscribeRealtime = initRealtimeSync({
      onAttendanceUpdate: (data) => {
        if (data?.attendanceLogs && Array.isArray(data.attendanceLogs)) {
          setAttendanceLogs((prev) => {
            const merged = mergeAttendanceLogs(prev, data.attendanceLogs, getPendingRecordIdsSnapshot());
            saveOfflineCollection(OFFLINE_COLLECTION_KEYS.STAFF_ATTENDANCE, merged).catch(() => {});
            return merged;
          });
        }
      },
    });

    const unsubscribeFlush = onSyncFlushCompleted((result) => {
      if (result.attendanceLogs) {
        setAttendanceLogs((prev) => mergeAttendanceLogs(result.attendanceLogs!, prev, getPendingRecordIdsSnapshot()));
      }
    });

    return () => {
      unsubscribeRealtime();
      unsubscribeFlush();
    };
  }, []);

  // 2. Device GPS Tracking State
  const [deviceLat, setDeviceLat] = useState<number | null>(null);
  const [deviceLng, setDeviceLng] = useState<number | null>(null);
  const [realLat, setRealLat] = useState<number | null>(null);
  const [realLng, setRealLng] = useState<number | null>(null);
  const [isSimulated, setIsSimulated] = useState<boolean>(false);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [gpsStatus, setGpsStatus] = useState<'active' | 'locating' | 'denied' | 'unsupported' | 'timeout' | 'unavailable'>('locating');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsErrorMessage, setGpsErrorMessage] = useState<string | null>(null);
  const [gpsSource, setGpsSource] = useState<'high-accuracy' | 'standard' | 'simulated' | 'calibrated' | null>(null);

  // Early Departure & Half-Day Checkout Modal State
  const [earlyDepartureModal, setEarlyDepartureModal] = useState<{
    isOpen: boolean;
    roundedDist: number;
    deviceLat: number;
    deviceLng: number;
    diffMinutes: number;
    currentTimeStr: string;
    shiftEnd: string;
    status: 'Half Day' | 'Early Departure' | 'Check-Out';
    departureReason: string;
    customNote: string;
  } | null>(null);

  // Office Config Form State
  const [cfgLat, setCfgLat] = useState<string>(officeConfig.lat.toString());
  const [cfgLng, setCfgLng] = useState<string>(officeConfig.lng.toString());
  const [cfgRadius, setCfgRadius] = useState<string>(officeConfig.radius.toString());
  const [cfgMode, setCfgMode] = useState<'strict' | 'flexible' | 'testing'>(officeConfig.mode || 'strict');

  // Register New Staff Form State
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newDept, setNewDept] = useState('Speech Therapist');
  const [newStart, setNewStart] = useState('09:00');
  const [newEnd, setNewEnd] = useState('17:00');

  // Master Log Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // CareLogix Radar Map Visualizer States
  const [searchStaffMapQuery, setSearchStaffMapQuery] = useState('');
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [selectedStaffForInfo, setSelectedStaffForInfo] = useState<UserAccount | null>(null);

  // Attendance Correction Workflow States
  const [selectedLogForCorrection, setSelectedLogForCorrection] = useState<AttendanceLog | null>(null);
  const [isCorrectionModalOpen, setIsCorrectionModalOpen] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editingLogTime, setEditingLogTime] = useState('');
  const [editingLogStatus, setEditingLogStatus] = useState<AttendanceLog['status']>('On-Time');

  const applyLogUpdate = (
    logId: string,
    updater: (log: AttendanceLog) => AttendanceLog,
    toastMessage: string,
    toastType: 'success' | 'info' | 'warning' | 'error' = 'success'
  ) => {
    const nowIso = new Date().toISOString();
    let updatedLog: AttendanceLog | undefined;
    const nextLogs = attendanceLogs.map((log) => {
      if (log.id === logId) {
        updatedLog = {
          ...updater(log),
          syncStatus: 'pending',
          updatedAt: nowIso,
        };
        return updatedLog;
      }
      return log;
    });

    setAttendanceLogs(nextLogs);
    if (updatedLog) {
      syncStaffAttendanceMutation({
        action: 'update',
        log: updatedLog,
        recordId: logId,
        allLogs: nextLogs,
        modifiedBy: currentUser.name,
      }).then((res) => {
        if (res.synced) {
          setAttendanceLogs((cur) =>
            cur.map((l) => (l.id === logId ? { ...l, syncStatus: 'synced' } : l))
          );
        }
      });
    }
    onShowToast(
      isOnlineNow() ? toastMessage : `${toastMessage} (Saved offline — will sync automatically)`,
      toastType
    );
  };

  const handleSubmitCorrection = (req: AttendanceCorrectionRequest) => {
    if (!req.logId) return;
    applyLogUpdate(
      req.logId,
      (log) => ({
        ...log,
        correctionStatus: 'pending',
        correctionReason: req.reason,
        requestedTime: req.requestedTime,
        correctionRequestedAt: req.submittedAt,
      }),
      'Correction request submitted to Admin Zohaib Anwar for review!',
      'success'
    );
  };

  const handleApproveCorrection = (logId: string) => {
    applyLogUpdate(
      logId,
      (log) => {
        const reqTime = log.requestedTime || '12:30 PM';
        const datePart = log.timestamp.split(' ')[0] || new Date().toISOString().slice(0, 10);
        return {
          ...log,
          status: 'On-Time',
          timestamp: `${datePart} ${reqTime}`,
          correctionStatus: 'approved',
          correctedTimestamp: `${datePart} ${reqTime}`,
          adminCorrectionNote: 'Approved by Main Admin Zohaib Anwar',
        };
      },
      'Attendance correction approved! Updated to On-Time.',
      'success'
    );
  };

  const handleRejectCorrection = (logId: string) => {
    applyLogUpdate(
      logId,
      (log) => ({
        ...log,
        correctionStatus: 'rejected',
        adminCorrectionNote: 'Declined by Admin Zohaib',
      }),
      'Correction request rejected.',
      'warning'
    );
  };

  const handleManualSaveLogEdit = (logId: string) => {
    if (!editingLogTime.trim()) return;
    applyLogUpdate(
      logId,
      (log) => {
        const datePart = log.timestamp.split(' ')[0] || new Date().toISOString().slice(0, 10);
        return {
          ...log,
          timestamp: `${datePart} ${editingLogTime.trim()}`,
          status: editingLogStatus,
          correctionStatus: 'approved',
          adminCorrectionNote: 'Manually edited by Admin Zohaib Anwar',
        };
      },
      'Attendance record updated by Admin!',
      'success'
    );
    setEditingLogId(null);
  };

  // Live Date
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  // Resilient Multi-Tier GPS Acquisition Engine
  const handleRefreshGPS = (showToast = false) => {
    if (!navigator.geolocation) {
      setGpsStatus('unsupported');
      setGpsErrorMessage('Your browser or device does not support Geolocation GPS.');
      if (showToast) onShowToast('GPS is not supported by your browser.', 'error');
      return;
    }

    setIsLocating(true);
    setGpsStatus('locating');
    setGpsErrorMessage(null);

    const onLocationSuccess = (pos: GeolocationPosition, source: 'high-accuracy' | 'standard') => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const accuracy = Math.round(pos.coords.accuracy || 0);

      setRealLat(lat);
      setRealLng(lng);
      setDeviceLat(lat);
      setDeviceLng(lng);
      setGpsAccuracy(accuracy);
      setGpsSource(source);
      setIsSimulated(false);
      setGpsStatus('active');
      setIsLocating(false);
      setGpsErrorMessage(null);

      const dist = Math.round(calculateHaversineDistance(lat, lng, officeConfig.lat, officeConfig.lng));
      if (showToast) {
        if (dist <= officeConfig.radius) {
          onShowToast(`📍 GPS Active! Inside clinic boundary (${dist}m, ±${accuracy}m). Ready to Check-In!`, 'success');
        } else if (officeConfig.mode === 'flexible') {
          onShowToast(`📍 GPS Active: ${dist}m away (Flexible check-in mode active).`, 'info');
        } else if (officeConfig.mode === 'testing') {
          onShowToast(`📍 GPS Active: ${dist}m away (Testing mode enabled).`, 'info');
        } else {
          onShowToast(`Outside Office: You are ${dist}m away (allowed boundary: ${officeConfig.radius}m).`, 'warning');
        }
      }
    };

    // Tier 1: High Accuracy GPS (8s timeout)
    navigator.geolocation.getCurrentPosition(
      (pos) => onLocationSuccess(pos, 'high-accuracy'),
      (err) => {
        console.warn('High-accuracy GPS failed or timed out, trying standard accuracy fallback...', err);
        if (err.code === 1) {
          // Explicit permission denied
          setIsLocating(false);
          setGpsStatus('denied');
          setGpsErrorMessage(
            'GPS Permission Denied: Browser address bar me lock (padlock) icon par click karein, Location ko "Allow" karein, aur "Retry GPS" dabayein.'
          );
          if (showToast) onShowToast('Location permission denied. Please allow location in your browser settings.', 'error');
          return;
        }

        // Tier 2: Standard Accuracy (WiFi / Cell Triangulation, 15s timeout, 60s cache)
        navigator.geolocation.getCurrentPosition(
          (fallbackPos) => onLocationSuccess(fallbackPos, 'standard'),
          (fallbackErr) => {
            setIsLocating(false);
            if (fallbackErr.code === 1) {
              setGpsStatus('denied');
              setGpsErrorMessage(
                'Location Permission Denied: Please enable browser location permissions.'
              );
              if (showToast) onShowToast('Location permission denied in browser.', 'error');
            } else if (fallbackErr.code === 2) {
              setGpsStatus('unavailable');
              setGpsErrorMessage(
                'GPS Signal Weak Indoors: Satellite signal is weak indoors. Connect to Clinic WiFi or tap "Retry GPS".'
              );
              if (showToast) onShowToast('GPS position unavailable indoors. Tap "Retry GPS" or connect to WiFi.', 'warning');
            } else {
              setGpsStatus('timeout');
              setGpsErrorMessage(
                'GPS Request Timed Out: Please tap "Retry GPS" below.'
              );
              if (showToast) onShowToast('GPS search timed out. Tap "Retry GPS" to scan again.', 'warning');
            }
          },
          { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  // GPS Watcher & Automatic Geofence Detection
  useEffect(() => {
    // Initial lookup
    handleRefreshGPS(false);

    if (!navigator.geolocation) return;

    // Continuous background watch with resilient standard accuracy
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setRealLat(lat);
        setRealLng(lng);
        setGpsAccuracy(Math.round(pos.coords.accuracy || 0));
        setGpsStatus('active');
        setGpsErrorMessage(null);

        const dist = Math.round(calculateHaversineDistance(lat, lng, officeConfig.lat, officeConfig.lng));
        if (dist <= officeConfig.radius) {
          setDeviceLat(lat);
          setDeviceLng(lng);
          setIsSimulated(false);
        } else {
          setDeviceLat((prev) => (isSimulated ? prev : lat));
          setDeviceLng((prev) => (isSimulated ? prev : lng));
        }
      },
      (err) => {
        if (deviceLat === null) {
          if (err.code === 1) {
            setGpsStatus('denied');
            setGpsErrorMessage('Location permission denied in browser.');
          } else {
            setGpsStatus('unavailable');
          }
        }
      },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [officeConfig.lat, officeConfig.lng, officeConfig.radius, isSimulated]);

  // Distance & Geofence evaluation
  const distanceToOffice = useMemo(() => {
    if (deviceLat === null || deviceLng === null) return null;
    const d = calculateHaversineDistance(deviceLat, deviceLng, officeConfig.lat, officeConfig.lng);
    return Math.round(d);
  }, [deviceLat, deviceLng, officeConfig]);

  const isInsideGeofence = useMemo(() => {
    if (officeConfig.mode === 'testing') return true;
    if (distanceToOffice === null) return false;
    if (officeConfig.mode === 'flexible') return true;
    return distanceToOffice <= officeConfig.radius;
  }, [distanceToOffice, officeConfig]);

  // Today's Status for Current Employee
  const userTodayLogs = useMemo(() => {
    return attendanceLogs.filter((l) => l.empId === currentUser.username && l.date === todayStr);
  }, [attendanceLogs, currentUser.username, todayStr]);

  const hasCheckedInToday = useMemo(() => {
    return userTodayLogs.some((l) => l.type === 'Check-In' || l.status === 'On-Time' || l.status === 'Late');
  }, [userTodayLogs]);

  const hasCheckedOutToday = useMemo(() => {
    return userTodayLogs.some((l) => l.type === 'Check-Out');
  }, [userTodayLogs]);

  const hasBiometricRegistered = useMemo(() => {
    return isBiometricRegistered(currentUser.username);
  }, [currentUser.username]);

  // Handle Mark Attendance (Single Check-in and Single Check-out)
  const handleAttendance = (type: 'Check-In' | 'Check-Out') => {
    // 1. Check if user already marked
    if (type === 'Check-In' && hasCheckedInToday) {
      onShowToast('Aap aaj ka Check-In pehle hi kar chukay hain! Ek din me do dafa allowed nahi hai.', 'error');
      return;
    }

    if (type === 'Check-Out') {
      if (hasCheckedOutToday) {
        onShowToast('Aap aaj ka Check-Out pehle hi kar chukay hain! Double Check-Out allowed nahi hai.', 'error');
        return;
      }
      if (!hasCheckedInToday) {
        onShowToast('Check-Out karne se pehle Check-In karna zaroori hai!', 'warning');
        return;
      }
    }

    // 2. Check GPS Signal
    let currentLat = deviceLat;
    let currentLng = deviceLng;

    if (currentLat === null || currentLng === null) {
      if (officeConfig.mode === 'testing') {
        currentLat = officeConfig.lat + 0.0001;
        currentLng = officeConfig.lng + 0.0001;
        setDeviceLat(currentLat);
        setDeviceLng(currentLng);
      } else if (officeConfig.mode === 'flexible') {
        currentLat = officeConfig.lat;
        currentLng = officeConfig.lng;
        setDeviceLat(currentLat);
        setDeviceLng(currentLng);
      } else {
        onShowToast('GPS location abhi detect nahi hui. Barah-e-karam "Allow / Retry GPS" par click karein ya location permission allow karein.', 'warning');
        handleRefreshGPS(true);
        return;
      }
    }

    // 3. Geofence Boundary Check
    const dist = calculateHaversineDistance(currentLat, currentLng, officeConfig.lat, officeConfig.lng);
    const roundedDist = Math.round(dist);

    if (officeConfig.mode === 'strict' && dist > officeConfig.radius) {
      onShowToast(`Attendance Blocked! Aap is waqt office boundary se ${roundedDist}m door hain (Allowed limit: ${officeConfig.radius}m). Clinic pohnch kar check-in karein!`, 'error');
      return;
    }

    // 4. Anti-Spoofing: Staff members cannot check in using simulated coordinates
    if (!isAdmin && isSimulated && officeConfig.mode !== 'testing') {
      onShowToast('Security Block: Simulated coordinates staff attendance k liye allowed nahi hain. Device ka live GPS on karein.', 'error');
      return;
    }

    // 5. Calculate Timing and Status
    const now = new Date();
    const currentTimeStr = now.toTimeString().slice(0, 5); // "HH:MM"
    let status: AttendanceLog['status'] = type === 'Check-Out' ? 'Check-Out' : 'On-Time';

    if (type === 'Check-In') {
      const shiftStart = currentUser.shiftStart || '09:00';
      if (currentTimeStr > shiftStart) {
        status = 'Late';
      } else {
        status = 'On-Time';
      }
    } else if (type === 'Check-Out') {
      const shiftEnd = currentUser.shiftEnd || '17:00';
      const [curH, curM] = currentTimeStr.split(':').map(Number);
      const [endH, endM] = shiftEnd.split(':').map(Number);
      const curTotalMinutes = curH * 60 + curM;
      const endTotalMinutes = endH * 60 + endM;
      const diffMinutes = endTotalMinutes - curTotalMinutes;

      // If leaving more than 15 minutes before scheduled shift end, open Early Departure / Half Day prompt
      if (diffMinutes > 15) {
        setEarlyDepartureModal({
          isOpen: true,
          roundedDist,
          deviceLat: currentLat,
          deviceLng: currentLng,
          diffMinutes,
          currentTimeStr,
          shiftEnd,
          status: diffMinutes >= 120 ? 'Half Day' : 'Early Departure',
          departureReason: 'Personal Emergency',
          customNote: '',
        });
        return;
      }
    }

    const safeLat = currentLat ?? officeConfig.lat;
    const safeLng = currentLng ?? officeConfig.lng;

    const newLogId = generateUUID();
    const nowIso = new Date().toISOString();
    const newLog: AttendanceLog = {
      id: newLogId,
      timestamp: now.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }),
      date: todayStr,
      time: currentTimeStr,
      month: now.toISOString().slice(0, 7),
      empId: currentUser.username,
      empName: currentUser.name,
      dept: currentUser.dept || currentUser.title || 'Therapist',
      shiftTiming: `${currentUser.shiftStart || '09:00'} - ${currentUser.shiftEnd || '17:00'}`,
      type: type,
      status: status,
      distance: `${roundedDist}m`,
      coords: `${safeLat.toFixed(4)}, ${safeLng.toFixed(4)}`,
      verified: true,
      syncStatus: 'pending',
      updatedAt: nowIso,
    };

    const nextLogs = [newLog, ...attendanceLogs];
    setAttendanceLogs(nextLogs);
    syncStaffAttendanceMutation({
      action: 'create',
      log: newLog,
      recordId: newLogId,
      allLogs: nextLogs,
      modifiedBy: currentUser.name,
    }).then((res) => {
      if (res.synced) {
        setAttendanceLogs((cur) =>
          cur.map((l) => (l.id === newLogId ? { ...l, syncStatus: 'synced' } : l))
        );
      }
    });

    const baseMsg =
      status === 'Late'
        ? `Check-In Recorded as LATE (${currentTimeStr})`
        : `${type} Recorded Successfully (${roundedDist}m inside geofence)`;
    onShowToast(
      isOnlineNow() ? baseMsg : `${baseMsg} • Saved offline & queued for sync`,
      status === 'Late' ? 'warning' : 'success'
    );
  };

  const handleBiometricCheckIn = async () => {
    if (hasCheckedInToday) {
      onShowToast('Aap aaj ka Check-In pehle hi kar chukay hain! Ek din me do dafa allowed nahi hai.', 'error');
      return;
    }
    const result = await authenticateWithBiometrics(currentUser.username);
    if (result.success) {
      onShowToast(`Fingerprint Verified! Recording attendance for ${currentUser.name}...`, 'success');
      handleAttendance('Check-In');
    } else {
      onShowToast(result.message || 'Fingerprint verification failed. Password se login karein.', 'error');
    }
  };

  const handleConfirmEarlyCheckout = () => {
    if (!earlyDepartureModal) return;
    const { roundedDist, deviceLat, deviceLng, diffMinutes, currentTimeStr, status, departureReason, customNote } =
      earlyDepartureModal;
    const now = new Date();
    const fullReason = customNote.trim() ? `${departureReason}: ${customNote.trim()}` : departureReason;

    const safeLat = (typeof deviceLat === 'number' && !isNaN(deviceLat)) ? deviceLat : officeConfig.lat;
    const safeLng = (typeof deviceLng === 'number' && !isNaN(deviceLng)) ? deviceLng : officeConfig.lng;

    const newLogId = generateUUID();
    const nowIso = new Date().toISOString();
    const newLog: AttendanceLog = {
      id: newLogId,
      timestamp: now.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }),
      date: todayStr,
      time: currentTimeStr,
      month: now.toISOString().slice(0, 7),
      empId: currentUser.username,
      empName: currentUser.name,
      dept: currentUser.dept || currentUser.title || 'Therapist',
      shiftTiming: `${currentUser.shiftStart || '09:00'} - ${currentUser.shiftEnd || '17:00'}`,
      type: 'Check-Out',
      status: status,
      departureReason: fullReason,
      earlyDepartureMinutes: diffMinutes,
      isHalfDay: status === 'Half Day',
      distance: `${roundedDist}m`,
      coords: `${safeLat.toFixed(4)}, ${safeLng.toFixed(4)}`,
      verified: true,
      syncStatus: 'pending',
      updatedAt: nowIso,
    };

    const nextLogs = [newLog, ...attendanceLogs];
    setAttendanceLogs(nextLogs);
    setEarlyDepartureModal(null);
    syncStaffAttendanceMutation({
      action: 'create',
      log: newLog,
      recordId: newLogId,
      allLogs: nextLogs,
      modifiedBy: currentUser.name,
    }).then((res) => {
      if (res.synced) {
        setAttendanceLogs((cur) =>
          cur.map((l) => (l.id === newLogId ? { ...l, syncStatus: 'synced' } : l))
        );
      }
    });

    const msg =
      status === 'Half Day'
        ? `Check-Out Recorded as HALF-DAY (${Math.floor(diffMinutes / 60)}h ${diffMinutes % 60}m early: ${departureReason})`
        : `Check-Out Recorded as EARLY DEPARTURE (${Math.floor(diffMinutes / 60)}h ${diffMinutes % 60}m early)`;
    onShowToast(isOnlineNow() ? msg : `${msg} • Saved offline & queued for sync`, 'warning');
  };

  // Office Location Simulation (Guarded for Staff to prevent fraudulent check-in)
  const handleSimulateOfficeGPS = () => {
    // 1. Staff Members (Non-Admin): Cannot fake presence unless Testing Mode is enabled by Admin
    if (!isAdmin && officeConfig.mode !== 'testing') {
      if (realLat !== null && realLng !== null) {
        const realDist = Math.round(calculateHaversineDistance(realLat, realLng, officeConfig.lat, officeConfig.lng));
        if (realDist > officeConfig.radius && officeConfig.mode === 'strict') {
          onShowToast(
            `Attendance Security Block: Aap is waqt clinic se ${realDist}m door hain. Office pohnchne se pehle simulation allowed nahi hai. Clinic pohnch kar check-in karein!`,
            'error'
          );
          return;
        } else {
          // Employee IS physically at the office or in flexible mode
          setDeviceLat(realLat);
          setDeviceLng(realLng);
          setIsSimulated(false);
          onShowToast(`✅ Location verified (${realDist}m from office centre). Check-in enabled hai.`, 'success');
          return;
        }
      } else {
        onShowToast(
          'Location Security: Device GPS detect nahi ho saka. Barah-e-karam phone/browser ka location permission allow karein aur "Retry GPS" dabayein.',
          'warning'
        );
        handleRefreshGPS(true);
        return;
      }
    }

    // 2. Admin Mode or Testing Mode enabled
    setDeviceLat(officeConfig.lat + 0.0001);
    setDeviceLng(officeConfig.lng + 0.0001);
    setIsSimulated(true);
    setGpsStatus('active');
    setGpsErrorMessage(null);
    onShowToast('Testing Mode: Office coordinates simulated for system testing.', 'info');
  };

  // Admin: Save Geofence
  const handleSaveGeofence = () => {
    const lat = parseFloat(cfgLat);
    const lng = parseFloat(cfgLng);
    const radius = parseInt(cfgRadius, 10);

    if (isNaN(lat) || isNaN(lng) || isNaN(radius)) {
      onShowToast('Please enter valid numerical coordinates and radius.', 'error');
      return;
    }

    setOfficeConfig({
      ...officeConfig,
      lat,
      lng,
      radius,
      mode: cfgMode,
    });
    onShowToast(`Geofence settings updated successfully! Mode: ${cfgMode.toUpperCase()} (${radius}m radius).`, 'success');
  };

  // Admin: Set Current Device GPS as Office Center
  const handleSetDeviceAsOffice = () => {
    if (deviceLat !== null && deviceLng !== null) {
      setCfgLat(deviceLat.toFixed(8));
      setCfgLng(deviceLng.toFixed(8));
      setOfficeConfig((prev) => ({
        ...prev,
        lat: deviceLat,
        lng: deviceLng,
      }));
      onShowToast('Current Device GPS coordinates set as Office Centre!', 'success');
      return;
    }

    // If deviceLat is null, acquire immediately
    if (!navigator.geolocation) {
      onShowToast('GPS is not supported by your browser.', 'error');
      return;
    }

    onShowToast('Acquiring current GPS location to set as Office Centre...', 'info');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setDeviceLat(lat);
        setDeviceLng(lng);
        setRealLat(lat);
        setRealLng(lng);
        setCfgLat(lat.toFixed(8));
        setCfgLng(lng.toFixed(8));
        setOfficeConfig((prev) => ({
          ...prev,
          lat,
          lng,
        }));
        setGpsStatus('active');
        onShowToast('✅ Live device GPS pinned as Office Centre successfully!', 'success');
      },
      () => {
        onShowToast('Could not acquire GPS. Please allow browser location permissions.', 'error');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  // Admin: Add New Staff Member
  const handleRegisterStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const id = newId.trim().toLowerCase();
    if (!id || !newName.trim() || !newPass.trim()) {
      onShowToast('Please fill all required fields.', 'error');
      return;
    }

    if (users[id]) {
      onShowToast(`User ID '${id}' is already registered!`, 'error');
      return;
    }

    const branchName = (officeConfig.officeName || '').toLowerCase().includes('pechs')
      ? 'PECHS Branch'
      : 'Johar Branch (Main Branch)';
    const cleanStaffKey = id.toUpperCase();

    const newUser: UserAccount = {
      username: id,
      name: newName.trim(),
      pass: newPass.trim(),
      role: 'staff',
      category: 'therapist',
      title: newDept,
      staffKey: cleanStaffKey,
      avatarInitials: newName.trim().slice(0, 2).toUpperCase(),
      dept: newDept,
      branch: branchName,
      shiftStart: newStart,
      shiftEnd: newEnd,
    };

    onAddUser(newUser);
    setNewId('');
    setNewName('');
    setNewPass('');
    onShowToast(`Staff profile for '${newUser.name}' registered & added to Selected Specialists!`, 'success');
  };

  // Admin: Export CSV
  const handleExportAttendanceCsv = () => {
    if (attendanceLogs.length === 0) {
      onShowToast('No attendance records to export.', 'warning');
      return;
    }

    let csv = 'Timestamp,Date,Employee ID,Employee Name,Department,Shift Timings,Action,Status,Distance,Coordinates\n';
    attendanceLogs.forEach((l) => {
      csv += `"${l.timestamp}","${l.date}","${l.empId}","${l.empName}","${l.dept}","${l.shiftTiming}","${l.type}","${l.status}","${l.distance}","${l.coords}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `TherapyHub_Attendance_Report_${todayStr}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    onShowToast('Attendance CSV downloaded successfully', 'success');
  };

  // Admin: Clear Logs
  const handleClearLogs = () => {
    onRequestConfirm(
      'Clear All Attendance Records',
      'Are you sure you want to permanently clear all historical attendance records? This action cannot be undone.',
      () => {
        setAttendanceLogs([]);
        syncStaffAttendanceMutation({
          action: 'delete',
          recordId: 'clear_all_staff_logs',
          allLogs: [],
          modifiedBy: currentUser.name,
          clearAll: true,
        });
        onShowToast('All attendance logs have been cleared.', 'info');
      }
    );
  };

  // Filter Master Logs
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  });

  const [portalSubTab, setPortalSubTab] = useState<'live-checkin' | 'monthly-payroll'>('live-checkin');
  const [monthFilterForLogs, setMonthFilterForLogs] = useState<string>('selected');

  const monthLabel = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [selectedMonth]);

  const handlePrevMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleNextMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  // Month days with Sundays auto-detected
  const monthDays = useMemo(() => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const totalDays = new Date(year, month, 0).getDate();
    const list = [];
    for (let d = 1; d <= totalDays; d++) {
      const dObj = new Date(year, month - 1, d);
      const dayOfWeek = dObj.getDay(); // 0 is Sunday
      list.push({
        dayNum: d,
        dateStr: `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        isSunday: dayOfWeek === 0,
        dayShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dayOfWeek],
      });
    }
    return list;
  }, [selectedMonth]);

  const sundaysInMonth = useMemo(() => monthDays.filter((d) => d.isSunday).length, [monthDays]);
  const workingDaysInMonth = useMemo(() => monthDays.length - sundaysInMonth, [monthDays, sundaysInMonth]);

  // Filter Master Logs with Month Filter
  const filteredMasterLogs = useMemo(() => {
    const s = searchQuery.toLowerCase().trim();
    const d = deptFilter.toLowerCase().trim();
    return attendanceLogs.filter((log) => {
      const matchMonth =
        monthFilterForLogs === 'all' || log.date.startsWith(selectedMonth);
      const matchSearch =
        !s || log.empName.toLowerCase().includes(s) || log.empId.toLowerCase().includes(s);
      const matchDept = !d || (log.dept && log.dept.toLowerCase().includes(d));
      const matchStatus =
        statusFilter === 'ALL' || log.status === statusFilter || log.type === statusFilter;
      return matchMonth && matchSearch && matchDept && matchStatus;
    });
  }, [attendanceLogs, searchQuery, deptFilter, statusFilter, monthFilterForLogs, selectedMonth]);

  // Analytics Stats - Strictly isolate staff by active branch
  const staffList: UserAccount[] = useMemo(() => {
    const all = (Object.values(users) as UserAccount[]).filter((u) => u.role === 'staff');
    if (effectiveBranch === 'all') return all;
    return all.filter((u) => {
      const b = (u.branch || '').toLowerCase();
      return effectiveBranch === 'pechs' ? b.includes('pechs') : b.includes('johar') || !b.includes('pechs');
    });
  }, [users, effectiveBranch]);
  const todayLogs = attendanceLogs.filter((l) => l.date === todayStr);
  const activeStaffIds = new Set(todayLogs.map((l) => l.empId));
  const latesToday = todayLogs.filter((l) => l.status === 'Late').length;

  // CareLogix Dashboard Feeds
  const recentPunchesToday = useMemo(() => {
    return todayLogs.slice(-6).reverse();
  }, [todayLogs]);

  const upcomingShiftsToday = useMemo(() => {
    return staffList.slice(0, 6).map((staff, idx) => ({
      id: staff.username || idx.toString(),
      name: staff.name,
      dept: staff.dept || staff.title || 'Therapy Unit',
      shiftTime: `${staff.shiftStart || '09:00'} - ${staff.shiftEnd || '17:00'}`,
      isClockedIn: activeStaffIds.has(staff.username),
    }));
  }, [staffList, activeStaffIds]);

  const radarStaffNodes = useMemo(() => {
    const query = searchStaffMapQuery.toLowerCase().trim();
    const allStaffCandidates: UserAccount[] = [...staffList];
    if (!allStaffCandidates.some((s) => s.username === currentUser.username)) {
      allStaffCandidates.unshift(currentUser);
    }

    const filtered = query
      ? allStaffCandidates.filter(
          (s) =>
            s.name.toLowerCase().includes(query) ||
            s.username.toLowerCase().includes(query) ||
            (s.dept || '').toLowerCase().includes(query)
        )
      : allStaffCandidates;

    return filtered.map((staff, index) => {
      const isMe = staff.username === currentUser.username;
      const staffCheckIn = todayLogs.find((l) => l.empId === staff.username && l.type === 'Check-In');
      const staffCheckOut = todayLogs.find((l) => l.empId === staff.username && l.type === 'Check-Out');
      const isClockedIn = !!staffCheckIn && !staffCheckOut;
      const isClockedOut = !!staffCheckOut;

      let distMeters = 25;
      if (isMe) {
        distMeters = distanceToOffice ?? (isInsideGeofence ? 20 : 350);
      } else if (staffCheckIn) {
        const parsed = parseInt(staffCheckIn.distance.replace(/[^\d]/g, ''), 10);
        distMeters = !isNaN(parsed) && parsed > 0 ? parsed : 25 + ((index * 17) % 110);
      } else {
        distMeters = 240 + ((index * 37) % 180);
      }

      const radiusLimit = officeConfig.radius || 200;
      const isOutOfBounds = distMeters > radiusLimit;

      let statusType: 'clocked-in' | 'clocked-out' | 'out-of-bounds' = 'clocked-out';
      if (isOutOfBounds) {
        statusType = 'out-of-bounds';
      } else if (isClockedIn) {
        statusType = 'clocked-in';
      } else {
        statusType = 'clocked-out';
      }

      const hash = (staff.username || staff.name).split('').reduce((acc, c) => acc + c.charCodeAt(0), index * 23);
      const angleRad = (((hash * 59) % 360) * Math.PI) / 180;

      const R_PX = 135;
      const normalizedRatio = Math.min(distMeters / radiusLimit, 1.45);
      const nodeR = normalizedRatio * R_PX;
      const cx = 300;
      const cy = 195;
      const x = cx + nodeR * Math.cos(angleRad);
      const y = cy + nodeR * Math.sin(angleRad);

      const initials = (staff.name || staff.username || 'ST')
        .split(' ')
        .map((w) => w[0])
        .join('')
        .substring(0, 2)
        .toUpperCase();

      return {
        staff,
        isMe,
        isClockedIn,
        isClockedOut,
        isOutOfBounds,
        statusType,
        distMeters,
        x,
        y,
        initials,
        timeString: staffCheckIn ? staffCheckIn.time : staff.shiftStart || '09:00',
      };
    });
  }, [staffList, currentUser, searchStaffMapQuery, todayLogs, distanceToOffice, isInsideGeofence, officeConfig.radius]);

  // Monthly Payroll calculation for all staff members
  const staffPayrollList = useMemo(() => {
    return staffList.map((staff) => {
      const staffId = staff.username || staff.id || '';
      const staffMonthLogs = attendanceLogs.filter(
        (l) => l.empId === staffId && l.date.startsWith(selectedMonth)
      );
      const presentDates = new Set(
        staffMonthLogs.filter((l) => l.type === 'Check-In').map((l) => l.date)
      );
      const presentDays = presentDates.size;
      const lateDays = staffMonthLogs.filter(
        (l) => l.type === 'Check-In' && l.status === 'Late'
      ).length;
      const halfDays = staffMonthLogs.filter(
        (l) => l.status === 'Half Day' || l.isHalfDay
      ).length;
      const earlyDepartures = staffMonthLogs.filter(
        (l) => l.status === 'Early Departure'
      ).length;
      const absentDays = Math.max(0, workingDaysInMonth - presentDays);
      // Half-days count as 0.5 day; Sundays count as paid weekly off
      const payableDays = Math.max(0, presentDays - (halfDays * 0.5) + sundaysInMonth);
      const attendanceRate =
        workingDaysInMonth > 0 ? Math.round(((presentDays - (halfDays * 0.5)) / workingDaysInMonth) * 100) : 0;

      return {
        staff,
        presentDays,
        lateDays,
        halfDays,
        earlyDepartures,
        absentDays,
        payableDays,
        attendanceRate,
        sundaysCount: sundaysInMonth,
        totalLogs: staffMonthLogs.length,
      };
    });
  }, [staffList, attendanceLogs, selectedMonth, workingDaysInMonth, sundaysInMonth]);

  // Current user's personal monthly payroll / attendance stats
  const currentUserPayroll = useMemo(() => {
    const staffId = currentUser.username || currentUser.id || '';
    const myMonthLogs = attendanceLogs.filter(
      (l) => l.empId === staffId && l.date.startsWith(selectedMonth)
    );
    const presentDates = new Set(
      myMonthLogs.filter((l) => l.type === 'Check-In').map((l) => l.date)
    );
    const presentDays = presentDates.size;
    const lateDays = myMonthLogs.filter(
      (l) => l.type === 'Check-In' && l.status === 'Late'
    ).length;
    const halfDays = myMonthLogs.filter(
      (l) => l.status === 'Half Day' || l.isHalfDay
    ).length;
    const earlyDepartures = myMonthLogs.filter(
      (l) => l.status === 'Early Departure'
    ).length;
    const absentDays = Math.max(0, workingDaysInMonth - presentDays);
    const payableDays = Math.max(0, presentDays - (halfDays * 0.5) + sundaysInMonth);
    const attendanceRate =
      workingDaysInMonth > 0 ? Math.round(((presentDays - (halfDays * 0.5)) / workingDaysInMonth) * 100) : 0;

    return {
      staff: currentUser,
      presentDays,
      lateDays,
      halfDays,
      earlyDepartures,
      absentDays,
      payableDays,
      attendanceRate,
      sundaysCount: sundaysInMonth,
      totalLogs: myMonthLogs.length,
    };
  }, [currentUser, attendanceLogs, selectedMonth, workingDaysInMonth, sundaysInMonth]);

  // Displayed payroll list: STRICTLY only current employee when !isAdmin, or all staff for admin
  const displayedPayrollList = useMemo(() => {
    if (isAdmin) return staffPayrollList;
    return [currentUserPayroll];
  }, [isAdmin, staffPayrollList, currentUserPayroll]);

  const handleExportPayrollCsv = () => {
    if (!isAdmin) {
      let csv =
        'Employee ID,Employee Name,Department,Shift Timing,Total Days,Sundays (Off),Working Days,Days Present,Half Days,Early Departures,Days Late,Days Absent,Payable Days,Attendance Rate\n';
      const item = currentUserPayroll;
      csv += `"${item.staff.username || item.staff.id || ''}","${item.staff.name}","${item.staff.dept || currentUser.title || 'Staff'}","${
        item.staff.shiftStart || '09:00'
      } - ${item.staff.shiftEnd || '17:00'}",${monthDays.length},${sundaysInMonth},${
        workingDaysInMonth
      },${item.presentDays},${item.halfDays},${item.earlyDepartures},${item.lateDays},${item.absentDays},${item.payableDays},"${
        item.attendanceRate
      }%"\n`;
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.setAttribute('href', url);
      a.setAttribute('download', `My_Attendance_Slip_${currentUser.username}_${selectedMonth}.csv`);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      onShowToast(`Personal attendance slip for ${monthLabel} downloaded!`, 'success');
      return;
    }

    let csv =
      'Employee ID,Employee Name,Department,Shift Timing,Total Days,Sundays (Off),Working Days,Days Present,Half Days,Early Departures,Days Late,Days Absent,Payable Days,Attendance Rate\n';
    staffPayrollList.forEach((item) => {
      csv += `"${item.staff.username || item.staff.id || ''}","${item.staff.name}","${item.staff.dept || 'Staff'}","${
        item.staff.shiftStart || '09:00'
      } - ${item.staff.shiftEnd || '17:00'}",${monthDays.length},${sundaysInMonth},${
        workingDaysInMonth
      },${item.presentDays},${item.halfDays},${item.earlyDepartures},${item.lateDays},${item.absentDays},${item.payableDays},"${
        item.attendanceRate
      }%"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `TherapyHub_Staff_Payroll_${selectedMonth}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    onShowToast(`Payroll sheet for ${monthLabel} exported!`, 'success');
  };

  // Theme Styling
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';
  const isEmerald = theme === 'emerald';
  const isSapphire = theme === 'sapphire';
  const isAmethyst = theme === 'amethyst';
  const isNordic = theme === 'nordic';

  const cardBg = isWarmLinen
    ? 'bg-[#fcfbf7] border-[#e2ddd1] text-stone-900 shadow-sm'
    : isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : isObsidian
    ? 'bg-neutral-900 border-neutral-800 text-white shadow-xl'
    : isEmerald
    ? 'bg-[#061b15]/95 border-[#15463b] text-white shadow-xl'
    : isSapphire
    ? 'bg-[#091129]/95 border-indigo-950/80 text-white shadow-xl'
    : isAmethyst
    ? 'bg-[#140b22]/95 border-purple-950/80 text-white shadow-xl'
    : isNordic
    ? 'bg-[#151f30]/95 border-slate-700/60 text-slate-100 shadow-xl'
    : 'bg-slate-900/95 border-slate-800 text-white shadow-xl';

  const innerBoxBg = isWarmLinen
    ? 'bg-[#f4f1ea] border-[#e2ddd1]'
    : isLight
    ? 'bg-slate-50 border-slate-200'
    : isObsidian
    ? 'bg-black border-neutral-800'
    : isEmerald
    ? 'bg-[#03130f] border-[#15463b]/70'
    : isSapphire
    ? 'bg-[#060c20] border-indigo-900/40'
    : isAmethyst
    ? 'bg-[#0e071a] border-purple-900/40'
    : isNordic
    ? 'bg-[#0d1624] border-slate-700/40'
    : 'bg-slate-950 border-slate-800/80';

  const inputBg = isWarmLinen
    ? 'bg-white border-[#dcd7cb] text-stone-900 focus:border-emerald-600'
    : isLight
    ? 'bg-white border-slate-300 text-slate-800 focus:border-sky-500'
    : isObsidian
    ? 'bg-black border-neutral-800 text-neutral-100 focus:border-amber-400'
    : isEmerald
    ? 'bg-[#041410] border-[#15463b] text-emerald-100 focus:border-emerald-400'
    : isSapphire
    ? 'bg-[#060d24] border-indigo-800/60 text-indigo-100 focus:border-cyan-400'
    : isAmethyst
    ? 'bg-[#10081e] border-purple-800/60 text-purple-100 focus:border-pink-400'
    : isNordic
    ? 'bg-[#0e1826] border-slate-700 text-slate-100 focus:border-cyan-400'
    : 'bg-slate-950 border-slate-800 text-slate-100 focus:border-cyan-400';

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. Top Clinical Welcome Banner */}
      <div
        className={`rounded-3xl p-6 text-white shadow-xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
          isLight
            ? 'bg-gradient-to-r from-sky-700 to-indigo-800 border-sky-600'
            : isEmerald
            ? 'bg-gradient-to-r from-[#0d473a] to-[#042018] border-[#185e4e]'
            : isSapphire
            ? 'bg-gradient-to-r from-blue-900 to-indigo-950 border-indigo-800'
            : isAmethyst
            ? 'bg-gradient-to-r from-purple-950 to-[#220935] border-purple-800/50'
            : isNordic
            ? 'bg-gradient-to-r from-slate-800 to-[#122033] border-slate-700'
            : 'bg-gradient-to-r from-cyan-950 via-slate-900 to-indigo-950 border-slate-800'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="p-1.5 rounded-2xl bg-white shadow-md border border-white/20 flex items-center justify-center shrink-0 w-fit">
            <img
              src="/therapy-hub-logo.jpg"
              alt="Therapy Hub"
              referrerPolicy="no-referrer"
              className="h-12 w-auto object-contain rounded-xl"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-xs font-semibold text-cyan-200 border border-white/10 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>Dept: {currentUser.dept || currentUser.title || 'Clinical Staff'}</span>
              </span>
              <span className="px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-xs font-mono font-bold text-emerald-200 border border-white/10 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Shift: {currentUser.shiftStart || '09:00'} - {currentUser.shiftEnd || '17:00'}</span>
              </span>
              <span className="px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-xs font-bold text-amber-200 border border-white/10 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-300" />
                <span>{effectiveBranch === 'pechs' ? 'PECHS Branch Campus' : 'Johar Main Branch'}</span>
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{currentUser.name}</h2>
            <p className="text-xs text-slate-300 font-medium">
              Therapy Hub Smart Geofence Attendance Portal — Daily Single Check-In & Check-Out verification.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          {/* Month Navigator */}
          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-1.5 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 hover:bg-white/10 rounded-xl text-white transition-colors cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-2 text-center">
              <span className="text-[10px] uppercase tracking-wider text-cyan-200 font-bold block">
                Payroll Month
              </span>
              <span className="text-xs font-black font-mono text-white whitespace-nowrap">
                {monthLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 hover:bg-white/10 rounded-xl text-white transition-colors cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-2.5 px-4 text-right flex flex-col justify-center items-end shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-cyan-200 font-bold">Today</span>
            <span className="text-xs font-bold font-mono text-white whitespace-nowrap">{todayFormatted}</span>
          </div>
        </div>
      </div>

      {/* Sub-Tab Navigation: Live GPS Check-In vs Monthly Register & Payroll */}
      <div
        className={`flex items-center justify-between flex-wrap gap-3 p-1.5 rounded-2xl border no-print ${
          isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/25 border-slate-800/80'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPortalSubTab('live-checkin')}
            className={`py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              portalSubTab === 'live-checkin'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                : isLight
                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Live GPS Check-In</span>
          </button>

          <button
            type="button"
            onClick={() => setPortalSubTab('monthly-payroll')}
            className={`py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              portalSubTab === 'monthly-payroll'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                : isLight
                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <FileSpreadsheet className={`w-3.5 h-3.5 ${portalSubTab === 'monthly-payroll' ? 'text-cyan-100' : isLight ? 'text-cyan-600' : 'text-cyan-300'}`} />
            <span>
              {isAdmin ? `Monthly Register & Payroll (${monthLabel})` : `My Monthly Attendance (${monthLabel})`}
            </span>
          </button>
        </div>

        {portalSubTab === 'monthly-payroll' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportPayrollCsv}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isAdmin ? 'Export Payroll CSV' : 'Export My Attendance CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className={`border text-xs font-semibold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                isLight
                  ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isAdmin ? 'Print Register' : 'Print My Slip'}</span>
            </button>
          </div>
        )}
      </div>

      {portalSubTab === 'monthly-payroll' ? (
        <div className="space-y-6">
          {/* Monthly KPI Overview */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
            <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center border ${isLight ? 'bg-cyan-50 text-cyan-600 border-cyan-200' : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'}`}>
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Month Days</div>
                <div className={`text-2xl font-black ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>{monthDays.length} Days</div>
              </div>
            </div>

            <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center border ${isLight ? 'bg-purple-50 text-purple-600 border-purple-200' : 'bg-purple-500/10 text-purple-400 border-purple-500/20'}`}>
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Sundays (Paid Off)</div>
                <div className={`text-2xl font-black ${isLight ? 'text-purple-700' : 'text-purple-400'}`}>{sundaysInMonth} Sundays</div>
              </div>
            </div>

            <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center border ${isLight ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Working Days (Mon-Sat)</div>
                <div className={`text-2xl font-black ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>{workingDaysInMonth} Days</div>
              </div>
            </div>

            {isAdmin ? (
              <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center border ${isLight ? 'bg-indigo-50 text-indigo-600 border-indigo-200' : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'}`}>
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Staff Accounts</div>
                  <div className={`text-2xl font-black ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`}>{staffList.length}</div>
                </div>
              </div>
            ) : (
              <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center border ${isLight ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>My Payable Days</div>
                  <div className={`text-2xl font-black ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                    {currentUserPayroll.payableDays} <span className={`text-xs font-normal ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>/ {monthDays.length}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Staff Monthly Payroll Summary Table (Personal for Staff, Full for Admin) */}
          <div className={`${cardBg} rounded-3xl p-6 border space-y-4`}>
            <div className={`flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b pb-4 ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <FileSpreadsheet className={`w-5 h-5 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                  <span>
                    {isAdmin
                      ? `Staff Payroll & Working Days Summary — ${monthLabel}`
                      : `My Monthly Attendance & Working Days — ${monthLabel}`}
                  </span>
                </h3>
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isAdmin
                    ? 'Calculates exact working days, presents, lates, and auto-credits Sundays as weekly off for all clinical staff.'
                    : `Personal confidential attendance summary for ${currentUser.name}. Working days, presents, and Sundays off.`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportPayrollCsv}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-2 px-3.5 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isAdmin ? 'Export Payroll CSV' : 'Export My Attendance CSV'}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto tabular-nums">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className={`border-b font-bold ${isLight ? 'border-slate-200 text-slate-600' : 'border-slate-800/60 text-slate-400'}`}>
                    <th className="p-3">{isAdmin ? 'Staff Member' : 'My Account'}</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Shift</th>
                    <th className="p-3 text-center">Working Days</th>
                    <th className="p-3 text-center">Present</th>
                    <th className="p-3 text-center">Late</th>
                    <th className="p-3 text-center">Absent</th>
                    <th className="p-3 text-center">Sundays (Off)</th>
                    <th className="p-3 text-center">Payable Days</th>
                    <th className="p-3 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className={`divide-y font-medium ${isLight ? 'divide-slate-200' : 'divide-slate-800/30'}`}>
                  {displayedPayrollList.map((item) => (
                    <tr key={item.staff.username || item.staff.id || 'me'} className={`transition-colors ${isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/20'}`}>
                      <td className="p-3">
                        <div className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>{item.staff.name}</div>
                        <div className={`text-[10px] font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{item.staff.username || item.staff.id}</div>
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${isLight ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'}`}>
                          {item.staff.dept || currentUser.title || 'Staff'}
                        </span>
                      </td>
                      <td className={`p-3 font-mono ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                        {item.staff.shiftStart || '09:00'} - {item.staff.shiftEnd || '17:00'}
                      </td>
                      <td className={`p-3 text-center font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{workingDaysInMonth}</td>
                      <td className={`p-3 text-center font-bold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>{item.presentDays}</td>
                      <td className={`p-3 text-center font-bold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>{item.lateDays}</td>
                      <td className={`p-3 text-center font-bold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>{item.absentDays}</td>
                      <td className={`p-3 text-center font-bold ${isLight ? 'text-purple-700' : 'text-purple-400'}`}>+{item.sundaysCount}</td>
                      <td className="p-3 text-center">
                        <span className={`px-2.5 py-1 rounded-lg text-xs font-black border ${isLight ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'}`}>
                          {item.payableDays} / {monthDays.length}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <span
                          className={`font-black ${
                            item.attendanceRate >= 85
                              ? isLight ? 'text-emerald-700' : 'text-emerald-400'
                              : item.attendanceRate >= 70
                              ? isLight ? 'text-amber-700' : 'text-amber-400'
                              : isLight ? 'text-rose-700' : 'text-rose-400'
                          }`}
                        >
                          {item.attendanceRate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Day-by-Day Month Breakdown Grid */}
          <div className={`${cardBg} rounded-3xl p-6 border space-y-4`}>
            <div className={`flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
              <div>
                <h4 className="text-sm font-bold flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-purple-400" />
                  <span>
                    {isAdmin
                      ? `Monthly Day-by-Day Calendar Breakdown (${monthLabel})`
                      : `My Day-by-Day Attendance Record (${monthLabel})`}
                  </span>
                </h4>
                <p className="text-xs text-slate-400">
                  {isAdmin
                    ? 'Sundays are automatically tagged as Off. Shows operational clinical days and attendance counts.'
                    : `Daily attendance verification for ${currentUser.name}. Shows check-in times and Sunday weekly off.`}
                </p>
              </div>
              <div className="flex items-center gap-2 text-[10px] flex-wrap">
                <span className="flex items-center gap-1 font-bold text-purple-400">
                  <span className="w-2.5 h-2.5 rounded bg-purple-500/30 border border-purple-500 inline-block" />
                  <span>Sunday (Paid Off)</span>
                </span>
                <span className="flex items-center gap-1 font-bold text-emerald-400">
                  <span className="w-2.5 h-2.5 rounded bg-emerald-500/30 border border-emerald-500 inline-block" />
                  <span>Present (On-Time)</span>
                </span>
                <span className="flex items-center gap-1 font-bold text-amber-400">
                  <span className="w-2.5 h-2.5 rounded bg-amber-500/30 border border-amber-500 inline-block" />
                  <span>Late Check-In</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {monthDays.map((d) => {
                const isToday = d.dateStr === todayStr;
                const isPast = d.dateStr < todayStr;
                // For non-admin, look up currentUser's attendance for this date
                const userDayCheckIn = attendanceLogs.find(
                  (l) => l.empId === currentUser.username && l.date === d.dateStr && (l.type === 'Check-In' || l.status === 'On-Time' || l.status === 'Late')
                );
                const userDayCheckOut = attendanceLogs.find(
                  (l) => l.empId === currentUser.username && l.date === d.dateStr && l.type === 'Check-Out'
                );

                return (
                  <div
                    key={d.dateStr}
                    className={`p-2.5 rounded-xl border text-xs transition-all tabular-nums ${
                      d.isSunday
                        ? isLight
                          ? 'bg-purple-50 border-purple-200 text-purple-900'
                          : 'bg-purple-950/40 border-purple-800/60 text-purple-200'
                        : isToday
                        ? isLight
                          ? 'bg-cyan-50 border-cyan-500 text-slate-900 shadow-sm ring-1 ring-cyan-500'
                          : 'bg-cyan-950/60 border-cyan-500/80 text-white shadow-sm ring-1 ring-cyan-500'
                        : userDayCheckIn
                        ? userDayCheckIn.status === 'Late'
                          ? isLight
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-amber-950/40 border-amber-800/60 text-amber-200'
                          : isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
                        : isPast
                        ? isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-slate-950/60 border-slate-800/80 text-slate-300'
                        : isLight
                        ? 'bg-white border-slate-200 text-slate-500'
                        : 'bg-slate-950/40 border-slate-800/50 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-bold text-sm">{d.dayNum}</span>
                      <span
                        className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          d.isSunday
                            ? isLight ? 'bg-purple-100 text-purple-800' : 'bg-purple-500/20 text-purple-300'
                            : isToday
                            ? isLight ? 'bg-cyan-100 text-cyan-800 font-bold' : 'bg-cyan-500/20 text-cyan-300 font-bold'
                            : isLight ? 'bg-slate-200 text-slate-600' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {d.dayShort}
                      </span>
                    </div>

                    <div className="mt-2 text-[11px] font-semibold space-y-0.5">
                      {d.isSunday ? (
                        <span className={`flex items-center gap-1 ${isLight ? 'text-purple-700' : 'text-purple-300'}`}>
                          <Sparkles className={`w-3 h-3 shrink-0 ${isLight ? 'text-purple-600' : 'text-purple-400'}`} />
                          <span>Sunday (Paid Off)</span>
                        </span>
                      ) : !isAdmin ? (
                        userDayCheckIn ? (
                          <div className="space-y-0.5">
                            <span
                              className={`flex items-center gap-1 font-bold ${
                                userDayCheckIn.status === 'Late'
                                  ? isLight ? 'text-amber-700' : 'text-amber-400'
                                  : userDayCheckIn.status === 'Half Day'
                                  ? isLight ? 'text-amber-600' : 'text-amber-300'
                                  : isLight ? 'text-emerald-700' : 'text-emerald-400'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>{userDayCheckIn.status}</span>
                            </span>
                            <span className={`text-[10px] font-mono block ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              In: {userDayCheckIn.time}
                              {userDayCheckOut ? ` • Out: ${userDayCheckOut.time}` : ''}
                            </span>
                          </div>
                        ) : isToday ? (
                          <span className={`font-bold flex items-center gap-1 ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>
                            <Clock className={`w-3 h-3 shrink-0 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                            <span>Today (Pending)</span>
                          </span>
                        ) : isPast ? (
                          <span className={`font-medium flex items-center gap-1 ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                            <XCircle className="w-3 h-3 shrink-0" />
                            <span>Absent / Off</span>
                          </span>
                        ) : (
                          <span className="text-slate-500 text-[10px]">Upcoming</span>
                        )
                      ) : (
                        <div className="space-y-0.5">
                          <span className={`text-[10px] block font-medium ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>Clinical Day</span>
                          {(() => {
                            const dayStaffPresents = new Set(
                              attendanceLogs
                                .filter((l) => l.date === d.dateStr && l.type === 'Check-In')
                                .map((l) => l.empId)
                            ).size;
                            return (
                              <span className={`text-[10px] font-mono font-bold block ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
                                {dayStaffPresents} / {staffList.length} Present
                              </span>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* 2. Staff Attendance Dashboard & Interactive Geofence Map */}
      <div className="space-y-6">
        {/* Top Breadcrumb & Executive Bar */}
        <div className={`p-4 rounded-3xl ${cardBg} border flex flex-col md:flex-row md:items-center justify-between gap-4`}>
          <div className={`flex items-center gap-2 text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span className="hover:text-cyan-500 transition-colors flex items-center gap-1.5 cursor-pointer">
              <Activity className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
              <span>Attendance</span>
            </span>
            <span className="text-slate-400 font-bold">&gt;</span>
            <span className={`font-bold ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>Map View</span>
            <span className="text-slate-400 font-bold">•</span>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${isLight ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'}`}>
              {effectiveBranch === 'pechs' ? 'PECHS Campus' : 'Johar Main Campus'}
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-3">
            {/* Staff Search in Map */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchStaffMapQuery}
                onChange={(e) => setSearchStaffMapQuery(e.target.value)}
                placeholder="Search for staff..."
                className={`pl-8 pr-3 py-1.5 rounded-xl text-xs font-medium w-44 sm:w-56 focus:outline-none focus:ring-1 focus:ring-cyan-500 border ${
                  isLight
                    ? 'bg-slate-100 border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-black/40 border-slate-700/80 text-white placeholder:text-slate-500'
                }`}
              />
              {searchStaffMapQuery && (
                <button
                  type="button"
                  onClick={() => setSearchStaffMapQuery('')}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 text-xs cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'}`}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Notification Bell */}
            <button
              type="button"
              className={`p-2 rounded-xl border relative transition-colors cursor-pointer ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  : 'bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border-slate-700/80'
              }`}
              title="Attendance Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="w-2 h-2 rounded-full bg-cyan-500 absolute top-1.5 right-1.5" />
            </button>

            {/* Manager Profile Chip */}
            <div
              className={`flex items-center gap-2.5 p-1 pl-1.5 pr-3 rounded-full border ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-800/80 border-slate-700/80'
              }`}
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-cyan-500 to-indigo-600 text-white font-black text-[11px] flex items-center justify-center shadow-xs">
                {(currentUser.name || 'ZA').split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase()}
              </div>
              <div className="leading-tight">
                <div className={`text-xs font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>{currentUser.name}</div>
                <div className={`text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isZohaibAdmin(currentUser) ? 'Lead Admin / Manager' : currentUser.title || 'Staff'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Dashboard Title & Date Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className={`text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              <span>Staff Attendance Dashboard</span>
            </h2>
            <p className={`text-xs font-medium mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Real-time geofenced check-in monitoring and clinical coverage radar.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-bold shadow-sm ${
                isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-800/90 border-slate-700/80 text-slate-200'
              }`}
            >
              <Calendar className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
              <span>Today, {todayFormatted}</span>
            </div>
          </div>
        </div>

        {/* Main Two-Column Row: Attendance Map (Left) + Mark Attendance (Right) */}
        <div className={`grid grid-cols-1 ${isMapExpanded ? 'lg:grid-cols-1' : 'lg:grid-cols-12'} gap-6 items-start`}>
          {/* Attendance Map Card */}
          <div className={`${isMapExpanded ? 'lg:col-span-12' : 'lg:col-span-8'} ${cardBg} rounded-3xl p-5 sm:p-6 border space-y-4 shadow-xl transition-all`}>
            {/* Map Header & Legend */}
            <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className={`text-base font-black flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  <Radio className="w-4 h-4 text-emerald-500" />
                  <span>Attendance Map</span>
                </h3>

                {/* Map Legend */}
                <div className="flex items-center gap-2.5 text-[11px] font-bold">
                  <span className={`flex items-center gap-1.5 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-500/30" />
                    <span>Clocked In</span>
                  </span>
                  <span className={`flex items-center gap-1.5 ${isLight ? 'text-blue-700' : 'text-blue-300'}`}>
                    <span className="w-2.5 h-2.5 rounded-full border-2 border-blue-500 bg-transparent" />
                    <span>Clocked Out</span>
                  </span>
                  <span className={`flex items-center gap-1.5 ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 flex items-center justify-center text-[8px] text-white font-black leading-none">×</span>
                    <span>Out of Bounds</span>
                  </span>
                </div>
              </div>

              {/* Map Controls */}
              <div className="flex items-center gap-1.5 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => handleRefreshGPS(true)}
                  disabled={isLocating}
                  className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700/80'
                  }`}
                  title="Refresh GPS Coordinates"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin text-cyan-500' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMapExpanded(!isMapExpanded)}
                  className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700/80'
                  }`}
                  title={isMapExpanded ? 'Collapse Map' : 'Expand Full Map'}
                >
                  {isMapExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Interactive SVG Radar Map Canvas */}
            <div className="relative rounded-2xl overflow-hidden border border-slate-800/80 bg-gradient-to-b from-[#0b1325] via-[#09101f] to-[#050b16] aspect-[16/10] min-h-[380px] flex items-center justify-center select-none shadow-inner">
              {/* Subtle Map / Grid Background Lines */}
              <svg className="absolute inset-0 w-full h-full opacity-30 pointer-events-none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <pattern id="carelogix-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#334155" strokeWidth="0.5" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#carelogix-grid)" />
              </svg>

              {/* SVG Radar Visualizer */}
              <svg viewBox="0 0 600 400" className="w-full h-full max-h-[460px] drop-shadow-md">
                <defs>
                  {/* Soft green glow gradient for geofence */}
                  <radialGradient id="geofenceGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
                    <stop offset="70%" stopColor="#10b981" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                  </radialGradient>
                  {/* Center clinic glow */}
                  <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Concentric Guide Rings */}
                {/* 50m */}
                <circle cx="300" cy="195" r="35" fill="none" stroke="#334155" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
                <text x="300" y="157" fill="#64748b" fontSize="8" fontFamily="monospace" textAnchor="middle">50m</text>

                {/* 100m */}
                <circle cx="300" cy="195" r="70" fill="none" stroke="#334155" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
                <text x="300" y="122" fill="#64748b" fontSize="8" fontFamily="monospace" textAnchor="middle">100m</text>

                {/* 150m */}
                <circle cx="300" cy="195" r="105" fill="none" stroke="#334155" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
                <text x="300" y="87" fill="#64748b" fontSize="8" fontFamily="monospace" textAnchor="middle">150m</text>

                {/* Main Geofence Circular Area (Matching Reference Image Figure 1) */}
                <circle
                  cx="300"
                  cy="195"
                  r="135"
                  fill="url(#geofenceGlow)"
                  stroke="#10b981"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  className="transition-all duration-300"
                />
                <text x="300" y="52" fill="#10b981" fontSize="9" fontWeight="bold" fontFamily="monospace" textAnchor="middle">
                  {officeConfig.radius}m Geofence Perimeter
                </text>

                {/* Outer Out-Of-Bounds Boundary Ring */}
                <circle cx="300" cy="195" r="175" fill="none" stroke="#e11d48" strokeWidth="1" strokeDasharray="4 4" opacity="0.3" />

                {/* Crosshair Axes */}
                <line x1="120" y1="195" x2="480" y2="195" stroke="#334155" strokeWidth="0.5" strokeDasharray="2 2" opacity="0.5" />
                <line x1="300" y1="20" x2="300" y2="370" stroke="#334155" strokeWidth="0.5" strokeDasharray="2 2" opacity="0.5" />

                {/* Central Clinic Building Marker */}
                <circle cx="300" cy="195" r="28" fill="url(#centerGlow)" />
                <g transform="translate(300, 195)">
                  {/* Clinic Icon Box */}
                  <rect x="-18" y="-18" width="36" height="36" rx="10" fill="#0284c7" stroke="#38bdf8" strokeWidth="2" />
                  <path
                    d="M-8 -6 L0 -12 L8 -6 L8 10 L-8 10 Z M-3 4 L-3 10 M3 4 L3 10 M-4 -2 L4 -2 M0 -6 L0 2"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Clinic Label Pill (From Figure 1: Healthcare Center - Main) */}
                  <rect x="-85" y="24" width="170" height="22" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="1" />
                  <text x="0" y="38" fill="#e2e8f0" fontSize="9.5" fontWeight="900" textAnchor="middle">
                    {effectiveBranch === 'pechs' ? 'Therapy Hub - PECHS' : 'Healthcare Center - Main'}
                  </text>
                </g>

                {/* Staff Avatar Nodes */}
                {radarStaffNodes.map((node) => {
                  const isSelected = selectedStaffForInfo?.username === node.staff.username;
                  const isClockedIn = node.statusType === 'clocked-in';
                  const isOutOfBounds = node.statusType === 'out-of-bounds';

                  return (
                    <g
                      key={node.staff.username || node.staff.id}
                      className="cursor-pointer transition-transform hover:scale-110"
                      onClick={() => setSelectedStaffForInfo(node.staff)}
                    >
                      {/* Halo ring for clocked-in nodes */}
                      {isClockedIn && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r="18"
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="1.5"
                          opacity="0.6"
                        />
                      )}
                      {isOutOfBounds && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r="18"
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth="1.5"
                          opacity="0.6"
                        />
                      )}

                      {/* Main Node Circle */}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="14"
                        fill={isClockedIn ? '#064e3b' : isOutOfBounds ? '#4c0519' : '#1e293b'}
                        stroke={isClockedIn ? '#10b981' : isOutOfBounds ? '#f43f5e' : '#38bdf8'}
                        strokeWidth={isSelected ? '3' : '2'}
                      />

                      {/* Staff Initials Text */}
                      <text
                        x={node.x}
                        y={node.y + 4}
                        fill="#ffffff"
                        fontSize="9"
                        fontWeight="bold"
                        textAnchor="middle"
                        pointerEvents="none"
                      >
                        {node.initials}
                      </text>

                      {/* Status Badge in corner of avatar */}
                      {isClockedIn && (
                        <circle cx={node.x + 10} cy={node.y - 10} r="4.5" fill="#10b981" stroke="#0f172a" strokeWidth="1" />
                      )}
                      {isOutOfBounds && (
                        <g transform={`translate(${node.x + 10}, ${node.y - 10})`}>
                          <circle cx="0" cy="0" r="4.5" fill="#ef4444" stroke="#0f172a" strokeWidth="1" />
                          <text x="0" y="3" fill="#ffffff" fontSize="7" fontWeight="bold" textAnchor="middle">×</text>
                        </g>
                      )}

                      {/* Name label beneath node */}
                      <text
                        x={node.x}
                        y={node.y + 24}
                        fill={isClockedIn ? '#6ee7b7' : isOutOfBounds ? '#fda4af' : '#94a3b8'}
                        fontSize="8.5"
                        fontWeight="600"
                        textAnchor="middle"
                      >
                        {node.staff.name.split(' ')[0]} {node.isMe ? '(You)' : ''}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Watermark in bottom right */}
              <div className="absolute bottom-2.5 right-3 text-[10px] font-mono text-slate-400 bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800 pointer-events-none">
                Map data ©2026 Therapy Hub Geofence
              </div>

              {/* Selected Staff Info Popover Card */}
              {selectedStaffForInfo && (
                <div className={`absolute top-4 left-4 p-3.5 rounded-2xl border shadow-2xl text-xs space-y-1.5 max-w-xs backdrop-blur-md animate-in fade-in zoom-in-95 ${
                  isLight ? 'bg-white/95 border-cyan-300 text-slate-900' : 'bg-slate-900/95 border-cyan-500/40 text-white'
                }`}>
                  <div className={`flex items-center justify-between border-b pb-1.5 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                    <span className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-white'}`}>{selectedStaffForInfo.name}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedStaffForInfo(null)}
                      className={`text-xs px-1 cursor-pointer ${isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'}`}
                    >
                      ✕
                    </button>
                  </div>
                  <div className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    Dept: <span className={`font-semibold ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>{selectedStaffForInfo.dept || selectedStaffForInfo.title || 'Therapy Staff'}</span>
                  </div>
                  <div className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    Shift: <span className={`font-mono tabular-nums ${isLight ? 'text-slate-900' : 'text-white'}`}>{selectedStaffForInfo.shiftStart || '09:00'} - {selectedStaffForInfo.shiftEnd || '17:00'}</span>
                  </div>
                  <div className={`text-[11px] flex items-center gap-1.5 pt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    <span>Status:</span>
                    {activeStaffIds.has(selectedStaffForInfo.username) ? (
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      }`}>
                        ✓ Clocked In
                      </span>
                    ) : (
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        isLight ? 'bg-slate-100 text-slate-600 border-slate-300' : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}>
                        Clocked Out
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Card: Mark Attendance (Matching Reference Image Figure 1) */}
          <div className={`${isMapExpanded ? 'lg:col-span-12' : 'lg:col-span-4'} ${cardBg} rounded-3xl p-6 border space-y-5 shadow-xl`}>
            <div className={`flex items-center justify-between border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
              <h3 className={`text-base font-black flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <Clock className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                <span>Mark Attendance</span>
              </h3>
              <span className={`text-[10px] font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full border ${
                isLight ? 'bg-cyan-50 text-cyan-700 border-cyan-200' : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'
              }`}>
                {officeConfig.radius}m Geofence
              </span>
            </div>

            {/* Primary Action Button (Big Clock-In / Clock-Out) */}
            <div className="space-y-2 pt-1">
              {!hasCheckedInToday ? (
                <button
                  type="button"
                  id="btnAttendanceCheckIn"
                  onClick={() => handleAttendance('Check-In')}
                  disabled={!isInsideGeofence}
                  className={`w-full py-4 px-4 rounded-2xl font-black text-sm shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                    !isInsideGeofence
                      ? isLight
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-75'
                        : 'bg-slate-800/70 text-slate-500 border-slate-700/60 cursor-not-allowed opacity-60'
                      : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white border-blue-400/40 shadow-blue-950/30 active:opacity-90 ring-2 ring-blue-400/20'
                  }`}
                >
                  <LogIn className="w-5 h-5" />
                  <span>Clock-In</span>
                </button>
              ) : !hasCheckedOutToday ? (
                <button
                  type="button"
                  id="btnAttendanceCheckOut"
                  onClick={() => handleAttendance('Check-Out')}
                  disabled={!isInsideGeofence}
                  className={`w-full py-4 px-4 rounded-2xl font-black text-sm shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                    !isInsideGeofence
                      ? isLight
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-75'
                        : 'bg-slate-800/70 text-slate-500 border-slate-700/60 cursor-not-allowed opacity-60'
                      : 'bg-gradient-to-r from-rose-600 via-red-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white border-rose-400/40 shadow-rose-950/30 active:opacity-90 ring-2 ring-rose-400/20'
                  }`}
                >
                  <LogOut className="w-5 h-5" />
                  <span>Clock-Out</span>
                </button>
              ) : (
                <div className={`w-full py-3.5 px-4 rounded-2xl border font-black text-xs text-center flex items-center justify-center gap-2 ${
                  isLight ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                }`}>
                  <CheckCircle2 className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                  <span>Attendance Completed for Today ✓</span>
                </div>
              )}

              <p className={`text-[11px] text-center font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Ensure you are within the designated geofence
              </p>
            </div>

            {/* 1-Touch Fingerprint Check-In if registered */}
            {hasBiometricRegistered && !hasCheckedInToday && (
              <button
                type="button"
                onClick={handleBiometricCheckIn}
                disabled={!isInsideGeofence}
                className={`w-full py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-2.5 shadow-lg transition-all cursor-pointer border ${
                  !isInsideGeofence
                    ? isLight
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-75'
                      : 'bg-slate-800/60 text-slate-500 border-slate-700/50 cursor-not-allowed opacity-60'
                    : 'bg-gradient-to-r from-cyan-600 via-teal-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 text-white border-cyan-400/40 shadow-cyan-950/30 active:opacity-90'
                }`}
                title="1-Touch Fingerprint Check-In"
              >
                <Fingerprint className="w-4 h-4 text-cyan-200" />
                <span>1-Touch Fingerprint Check-In</span>
              </button>
            )}

            {/* Status Indicators List (Matching Figure 1) */}
            <div className={`space-y-3 pt-2 border-t text-xs ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
              {/* Item 1: Current Location Geofence */}
              <div className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-slate-800/80'
              }`}>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isInsideGeofence ? 'bg-emerald-500 ring-2 ring-emerald-400/30' : 'bg-rose-500'
                    }`}
                  />
                  <span className={`font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Current Location:</span>
                </div>
                <span className={`font-black text-[11px] tabular-nums ${
                  isInsideGeofence
                    ? (isLight ? 'text-emerald-700' : 'text-emerald-300')
                    : (isLight ? 'text-rose-700' : 'text-rose-300')
                }`}>
                  {isInsideGeofence ? 'Within Geofence' : `Outside Geofence (${distanceToOffice ?? '—'}m)`}
                </span>
              </div>

              {/* Item 2: Attendance Status */}
              <div className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-slate-800/80'
              }`}>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      hasCheckedInToday ? (hasCheckedOutToday ? 'bg-blue-500' : 'bg-emerald-500') : 'bg-slate-500'
                    }`}
                  />
                  <span className={`font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Attendance Status:</span>
                </div>
                <span className={`font-black text-[11px] tabular-nums ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {hasCheckedOutToday
                    ? 'Clocked Out'
                    : hasCheckedInToday
                    ? `Clocked In (${todayLogs.find((l) => l.empId === currentUser.username && l.type === 'Check-In')?.time || 'Done'})`
                    : 'Clocked Out'}
                </span>
              </div>

              {/* Item 3: Today's Shifts */}
              <div className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/50 border-slate-800/80'
              }`}>
                <div className="flex items-center gap-2">
                  <Clock className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                  <span className={`font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Today's Shifts:</span>
                </div>
                <span className={`font-mono tabular-nums font-bold text-[11px] ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>
                  {currentUser.shiftStart || '08:00'} - {currentUser.shiftEnd || '16:00'}
                </span>
              </div>
            </div>

            {/* GPS Calibration & Admin Controls */}
            <div className={`space-y-2 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
              <button
                type="button"
                onClick={() => handleRefreshGPS(true)}
                disabled={isLocating}
                className={`w-full py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                    : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700/80'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin text-cyan-500' : ''}`} />
                <span>{isLocating ? 'Scanning Live Device GPS...' : 'Arrived at Clinic? Scan Live GPS'}</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={handleSimulateOfficeGPS}
                  className={`w-full py-1.5 px-3 rounded-xl text-[11px] font-semibold border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                      : 'bg-indigo-950/40 hover:bg-indigo-900/50 text-indigo-300 border-indigo-700/40'
                  }`}
                >
                  <Crosshair className={`w-3 h-3 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
                  <span>[Admin] Simulate Office GPS Coordinates</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Lower Split Cards: Recent Activity (Left) + Upcoming Shifts (Right) (From Figure 1) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 1. Recent Activity Card */}
          <div className={`${cardBg} rounded-3xl p-5 border space-y-3.5 shadow-xl`}>
            <div className={`flex items-center justify-between border-b pb-2.5 ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
              <h4 className={`text-sm font-black flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <Activity className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                <span>Recent Activity</span>
              </h4>
              <span className={`text-[10px] font-mono tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {recentPunchesToday.length} check-ins today
              </span>
            </div>

            <div className="space-y-2">
              {recentPunchesToday.length === 0 ? (
                <div className={`p-6 text-center text-xs border border-dashed rounded-2xl ${
                  isLight ? 'text-slate-500 border-slate-300' : 'text-slate-400 border-slate-800'
                }`}>
                  No attendance punches recorded yet today.
                </div>
              ) : (
                recentPunchesToday.map((log) => (
                  <div
                    key={log.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`font-mono tabular-nums text-[11px] font-semibold shrink-0 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {log.time}
                      </span>
                      <span className={`font-bold ${isLight ? 'text-slate-400' : 'text-slate-600'}`}>•</span>
                      <span className={`font-bold truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>{log.empName}</span>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 border ${
                        log.type === 'Check-In'
                          ? (isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30')
                          : (isLight ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-rose-500/20 text-rose-300 border-rose-500/30')
                      }`}
                    >
                      {log.type === 'Check-In' ? 'Clocked-In' : 'Clocked-Out'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 2. Upcoming Shifts / Staff Roster Card */}
          <div className={`${cardBg} rounded-3xl p-5 border space-y-3.5 shadow-xl`}>
            <div className={`flex items-center justify-between border-b pb-2.5 ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
              <h4 className={`text-sm font-black flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <Calendar className={`w-4 h-4 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
                <span>Upcoming Shifts</span>
              </h4>
              <span className={`text-[10px] font-mono tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {upcomingShiftsToday.length} staff scheduled
              </span>
            </div>

            <div className="space-y-2">
              {upcomingShiftsToday.length === 0 ? (
                <div className={`p-6 text-center text-xs border border-dashed rounded-2xl ${
                  isLight ? 'text-slate-500 border-slate-300' : 'text-slate-400 border-slate-800'
                }`}>
                  No shifts scheduled.
                </div>
              ) : (
                upcomingShiftsToday.map((shift) => (
                  <div
                    key={shift.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                      isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`font-mono tabular-nums text-[11px] font-semibold shrink-0 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {shift.shiftTime.split(' - ')[0]}
                      </span>
                      <span className={`font-bold ${isLight ? 'text-slate-400' : 'text-slate-600'}`}>•</span>
                      <div className="truncate">
                        <span className={`font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>{shift.name}</span>
                        <span className={`text-[10px] ml-1.5 font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>({shift.dept})</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          shift.isClockedIn ? 'bg-emerald-500 ring-2 ring-emerald-400/30' : 'bg-slate-500'
                        }`}
                      />
                      <span className={`text-[10px] font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {shift.isClockedIn ? 'On Duty' : 'Scheduled'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* 3. Personal Attendance History Table */}
        <div className={`${cardBg} rounded-3xl p-6 border space-y-4 shadow-xl`}>
          <div className={`flex justify-between items-center border-b pb-3 ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
            <h3 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
              <Clock className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
              <span>My Attendance History</span>
            </h3>
            <span className={`text-xs font-semibold tabular-nums px-2.5 py-1 rounded-full border ${
              isLight ? 'bg-slate-100 text-slate-700 border-slate-300' : 'bg-slate-800 text-slate-300 border-slate-700/60'
            }`}>
              {attendanceLogs.filter((l) => l.empId === currentUser.username).length} Records
            </span>
          </div>

          <div className={`overflow-x-auto rounded-2xl border ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`font-bold uppercase tracking-wider text-[11px] border-b ${
                  isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-slate-800/40 text-slate-400 border-slate-800/60'
                }`}>
                  <th className="p-3">Date & Timestamp</th>
                  <th className="p-3">Action Status</th>
                  <th className="p-3">Shift Window</th>
                  <th className="p-3">Verification</th>
                  <th className="p-3 text-right">Time Fix / Edit</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-medium ${isLight ? 'divide-slate-200' : 'divide-slate-800/30'}`}>
                {attendanceLogs.filter((l) => l.empId === currentUser.username).length === 0 ? (
                  <tr>
                    <td colSpan={5} className={`p-8 text-center ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      No attendance records logged yet.
                    </td>
                  </tr>
                ) : (
                  attendanceLogs
                    .filter((l) => l.empId === currentUser.username)
                    .map((log) => {
                      const isLate = log.status === 'Late';
                      const isHalfDay = log.status === 'Half Day' || log.isHalfDay;
                      const isEarly = log.status === 'Early Departure';
                      const isCheckOut = log.type === 'Check-Out' && !isHalfDay && !isEarly;
                      return (
                        <tr key={log.id} className={`transition-colors ${isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/20'}`}>
                          <td className={`p-3 font-mono tabular-nums ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                            <div>{log.timestamp}</div>
                            {log.correctedTimestamp && (
                              <div className={`text-[10px] font-mono tabular-nums ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                                Corrected: {log.correctedTimestamp}
                              </div>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="flex flex-col gap-0.5">
                              <span
                                className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold w-fit border ${
                                  isHalfDay
                                    ? (isLight ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/25 text-amber-300 border-amber-500/40 shadow-sm')
                                    : isEarly
                                    ? (isLight ? 'bg-orange-50 text-orange-800 border-orange-300' : 'bg-orange-500/25 text-orange-300 border-orange-500/40 shadow-sm')
                                    : isLate
                                    ? (isLight ? 'bg-yellow-50 text-yellow-800 border-yellow-300' : 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30')
                                    : isCheckOut
                                    ? (isLight ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-rose-500/20 text-rose-300 border-rose-500/30')
                                    : (isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30')
                                }`}
                              >
                                {log.status}
                              </span>
                              {log.departureReason && (
                                <span className={`text-[10px] italic ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                                  Reason: {log.departureReason}
                                  {log.earlyDepartureMinutes ? ` (${log.earlyDepartureMinutes}m early)` : ''}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={`p-3 font-mono tabular-nums ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>{log.shiftTiming}</td>
                          <td className="p-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`font-bold inline-flex items-center gap-1 text-xs tabular-nums ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Verified ({log.distance})</span>
                              </span>
                              {log.syncStatus === 'pending' && (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold border ${
                                    isLight ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  }`}
                                  title="Saved locally offline — waiting to sync"
                                >
                                  <CloudOff className="w-2.5 h-2.5" />
                                  <span>Pending</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            {log.correctionStatus === 'pending' ? (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold border px-2 py-1 rounded-lg ${
                                isLight ? 'text-amber-800 bg-amber-50 border-amber-300' : 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                              }`}>
                                ⏳ Requested ({log.requestedTime})
                              </span>
                            ) : log.correctionStatus === 'approved' ? (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold border px-2 py-1 rounded-lg ${
                                isLight ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                              }`}>
                                <CheckCheck className={`w-3 h-3 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                                <span>Admin Fixed</span>
                              </span>
                            ) : log.correctionStatus === 'rejected' ? (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold border px-2 py-1 rounded-lg ${
                                isLight ? 'text-rose-700 bg-rose-50 border-rose-200' : 'text-rose-300 bg-rose-500/10 border-rose-500/30'
                              }`}>
                                Declined
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLogForCorrection(log);
                                  setIsCorrectionModalOpen(true);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer border ${
                                  isLate
                                    ? (isLight ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300 shadow-sm' : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40 shadow-sm')
                                    : (isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700')
                                }`}
                                title="If you arrived on time but punched late, request Admin Zohaib for correction"
                              >
                                <Edit3 className={`w-3 h-3 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                                <span>{isLate ? 'Fix Late Check-In' : 'Request Fix'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3. ADMIN ONLY: Management, Analytics, Config & Master Logs */}
      {isAdmin && (
        <div className={`space-y-6 pt-4 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/60'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className={`text-lg font-black tracking-tight flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <ShieldCheck className={`w-5 h-5 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
                <span>Admin Attendance Control & Master Logs</span>
              </h3>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Live monitoring, geofence radius settings, and staff attendance register.
              </p>
            </div>
            <span className={`text-xs font-mono font-bold px-3 py-1 rounded-xl border ${
              isLight ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
            }`}>
              Admin Mode (Zohaib Anwar)
            </span>
          </div>

          {/* Attendance Late Correction Review Queue (Admin Zohaib Anwar Action Panel) */}
          {(() => {
            const pendingRequests = attendanceLogs.filter((l) => l.correctionStatus === 'pending');
            return (
              <div className={`${cardBg} rounded-3xl p-5 border ${isLight ? 'border-amber-300' : 'border-amber-500/30'} space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                    <h4 className={`text-sm font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      <AlertCircle className={`w-4 h-4 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                      <span className="tabular-nums">Pending Staff Check-In Correction Requests ({pendingRequests.length})</span>
                    </h4>
                  </div>
                  <span className={`text-[10px] font-mono px-2.5 py-1 rounded-full border font-semibold ${
                    isLight ? 'text-amber-800 bg-amber-50 border-amber-300' : 'text-amber-300 bg-amber-950/60 border-amber-800/40'
                  }`}>
                    Admin Zohaib Authorization
                  </span>
                </div>

                {pendingRequests.length === 0 ? (
                  <p className={`text-xs italic py-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    No pending correction requests from therapists. When staff request a late check-in fix, they appear here for your approval.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingRequests.map((reqLog) => (
                      <div
                        key={reqLog.id}
                        className={`p-3.5 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
                          isLight ? 'bg-amber-50/60 border-amber-200' : 'bg-slate-900/80 border-amber-500/20'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-white'}`}>{reqLog.empName}</span>
                            <span className={`font-mono text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>({reqLog.empId})</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border tabular-nums ${
                              isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            }`}>
                              Logged: {reqLog.status} ({reqLog.timestamp})
                            </span>
                          </div>
                          <p className={isLight ? 'text-slate-700' : 'text-slate-300'}>
                            <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Therapist Reason: </span>
                            <span className={`italic font-medium ${isLight ? 'text-amber-800' : 'text-amber-200'}`}>
                              "{reqLog.correctionReason || 'Arrived on time, delayed punch'}"
                            </span>
                          </p>
                          <div className={`text-[11px] flex items-center gap-2 tabular-nums ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>
                            <Clock className={`w-3 h-3 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                            <span>Requested Correct Time: <strong>{reqLog.requestedTime || 'On-Time'}</strong></span>
                            <span>•</span>
                            <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>Shift: {reqLog.shiftTiming}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                          <button
                            type="button"
                            onClick={() => handleApproveCorrection(reqLog.id)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>Approve & Set On-Time</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectCorrection(reqLog.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                              isLight
                                ? 'bg-white hover:bg-rose-50 text-rose-700 border-slate-300 hover:border-rose-300'
                                : 'bg-slate-800 hover:bg-rose-500/20 text-rose-300 border-slate-700 hover:border-rose-500/40'
                            }`}
                          >
                            <span>Decline</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Analytics Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg border ${
                isLight ? 'bg-cyan-50 text-cyan-700 border-cyan-200' : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
              }`}>
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Total Registered Staff</div>
                <div className={`text-2xl font-black tabular-nums ${isLight ? 'text-slate-900' : 'text-white'}`}>{staffList.length}</div>
              </div>
            </div>

            <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5`}>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg border ${
                isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
              }`}>
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Present Today</div>
                <div className={`text-2xl font-black tabular-nums ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>{activeStaffIds.size}</div>
              </div>
            </div>

            <div className={`${cardBg} rounded-2xl p-4 border flex items-center gap-3.5 col-span-2 md:col-span-1`}>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg border ${
                isLight ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}>
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className={`text-[11px] font-bold uppercase ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Lates Recorded Today</div>
                <div className={`text-2xl font-black tabular-nums ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>{latesToday}</div>
              </div>
            </div>
          </div>

          {/* Settings & Registration Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Geofence Configuration */}
            <div className={`${cardBg} rounded-3xl p-6 border space-y-4 lg:col-span-1`}>
              <h4 className={`text-sm font-bold flex items-center gap-2 border-b pb-2.5 ${isLight ? 'border-slate-200 text-slate-900' : 'border-slate-800/40 text-white'}`}>
                <Sliders className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                <span>Office Geofence Settings</span>
              </h4>

              {/* Branch Presets */}
              <div className="space-y-1.5">
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Quick Campus Presets
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCfgLat('24.91450000');
                      setCfgLng('67.13500000');
                      setCfgRadius('250');
                      setOfficeConfig({ lat: 24.9145, lng: 67.135, radius: 250 });
                      onShowToast('Loaded Johar Branch (Main Branch) Geofence coordinates!', 'info');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      isLight
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                        : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                    }`}
                  >
                    <span>★ Johar Main</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCfgLat('24.86146200');
                      setCfgLng('67.07000000');
                      setCfgRadius('200');
                      setOfficeConfig({ lat: 24.861462, lng: 67.07, radius: 200 });
                      onShowToast('Loaded PECHS Branch Geofence coordinates!', 'info');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      isLight
                        ? 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-300'
                        : 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border-cyan-500/40'
                    }`}
                  >
                    <span>PECHS Campus</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Geofence Enforcement Mode</label>
                  <select
                    value={cfgMode}
                    onChange={(e) => setCfgMode(e.target.value as 'strict' | 'flexible' | 'testing')}
                    className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-semibold`}
                  >
                    <option value="strict">Strict Boundary (Inside Radius Only)</option>
                    <option value="flexible">Flexible Mode (Log Distance, Allow Outside/Field)</option>
                    <option value="testing">Testing / Demo Mode (Allow Check-In Anywhere)</option>
                  </select>
                  <p className={`text-[10px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {cfgMode === 'strict'
                      ? 'Employees must be within allowed radius to punch.'
                      : cfgMode === 'flexible'
                      ? 'Employees can punch outside; system logs exact distance and tags field duty.'
                      : 'Testing Mode: GPS boundary check is bypassed for software rollout.'}
                  </p>
                </div>

                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Office Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={cfgLat}
                    onChange={(e) => setCfgLat(e.target.value)}
                    className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Office Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={cfgLng}
                    onChange={(e) => setCfgLng(e.target.value)}
                    className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className={`font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Allowed Radius (Meters)</label>
                    <span className={`font-mono tabular-nums font-bold text-xs ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>{cfgRadius}m</span>
                  </div>
                  <input
                    type="number"
                    value={cfgRadius}
                    onChange={(e) => setCfgRadius(e.target.value)}
                    className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-mono tabular-nums mb-1.5`}
                  />
                  <div className="flex gap-1 flex-wrap">
                    {[100, 150, 200, 300, 500, 1000].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setCfgRadius(r.toString())}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono tabular-nums cursor-pointer transition-all ${
                          cfgRadius === r.toString()
                            ? 'bg-cyan-500 text-slate-950 font-bold'
                            : isLight
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {r}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveGeofence}
                  className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2.5 rounded-xl text-xs transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Geofence Settings</span>
                </button>

                <button
                  type="button"
                  onClick={handleSetDeviceAsOffice}
                  className={`w-full font-semibold py-2 rounded-xl text-xs transition-all flex items-center justify-center gap-2 border cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                  title="Calibrate clinic office center with current phone/laptop location"
                >
                  <Compass className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                  <span>Pin My Current GPS as Office Centre (1-Click)</span>
                </button>
              </div>
            </div>

            {/* Register Staff Member */}
            <div className={`${cardBg} rounded-3xl p-6 border space-y-4 lg:col-span-2`}>
              <h4 className={`text-sm font-bold flex items-center gap-2 border-b pb-2.5 ${isLight ? 'border-slate-200 text-slate-900' : 'border-slate-800/40 text-white'}`}>
                <UserPlus className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                <span>Register Staff Member with Shift</span>
              </h4>

              <form onSubmit={handleRegisterStaff} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Username / ID</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. zohaib"
                      value={newId}
                      onChange={(e) => setNewId(e.target.value)}
                      className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs`}
                    />
                  </div>
                  <div>
                    <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="Zohaib"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs`}
                    />
                  </div>
                  <div>
                    <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Password</label>
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Department</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Speech Therapist"
                      value={newDept}
                      onChange={(e) => setNewDept(e.target.value)}
                      className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs`}
                    />
                  </div>
                  <div>
                    <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Shift Start</label>
                    <input
                      type="time"
                      required
                      value={newStart}
                      onChange={(e) => setNewStart(e.target.value)}
                      className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-mono`}
                    />
                  </div>
                  <div>
                    <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>Shift End</label>
                    <input
                      type="time"
                      required
                      value={newEnd}
                      onChange={(e) => setNewEnd(e.target.value)}
                      className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-xs font-mono`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Register Staff Member</span>
                </button>
              </form>

              {/* Registered Staff Mini Table */}
              <div className={`max-h-36 overflow-y-auto border rounded-xl ${isLight ? 'border-slate-200' : 'border-slate-800/50'}`}>
                <table className="w-full text-xs text-left border-collapse">
                  <thead className={`font-bold sticky top-0 ${isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800/50 text-slate-400'}`}>
                    <tr>
                      <th className="p-2">User ID</th>
                      <th className="p-2">Name</th>
                      <th className="p-2">Department</th>
                      <th className="p-2">Shift</th>
                      <th className="p-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/30'}`}>
                    {staffList.map((u) => (
                      <tr key={u.username} className={isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/20'}>
                        <td className={`p-2 font-mono font-bold ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>{u.username}</td>
                        <td className={`p-2 font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>{u.name}</td>
                        <td className={`p-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{u.dept || u.title}</td>
                        <td className={`p-2 font-mono tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {u.shiftStart || '09:00'} - {u.shiftEnd || '17:00'}
                        </td>
                        <td className="p-2 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteUser(u.username)}
                            className={`p-1 rounded transition-all cursor-pointer ${
                              isLight ? 'text-rose-600 hover:text-rose-700 hover:bg-rose-50' : 'text-rose-400 hover:text-rose-300 hover:bg-rose-500/10'
                            }`}
                            title="Remove Staff User"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Master Attendance Logs & Filter Table */}
          <div className={`${cardBg} rounded-3xl p-6 border space-y-4`}>
            <div className={`flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b pb-4 ${
              isLight ? 'border-slate-200' : 'border-slate-800/40'
            }`}>
              <div>
                <h4 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                  <span>Therapy Hub Master Attendance Records</span>
                </h4>
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Real-time verifiable check-in/out timestamps, distance, and geofence status.
                </p>
              </div>

              {/* Controls */}
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <div className="relative flex-grow sm:flex-grow-0">
                  <Search className={`w-3.5 h-3.5 absolute left-3 top-2.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />
                  <input
                    type="text"
                    placeholder="Search name or ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`pl-8 pr-3 py-1.5 ${inputBg} border rounded-xl text-xs w-full sm:w-44`}
                  />
                </div>

                <input
                  type="text"
                  placeholder="Filter Department..."
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className={`px-3 py-1.5 ${inputBg} border rounded-xl text-xs w-full sm:w-36`}
                />

                <select
                  value={monthFilterForLogs}
                  onChange={(e) => setMonthFilterForLogs(e.target.value)}
                  className={`px-3 py-1.5 ${inputBg} border rounded-xl text-xs font-semibold`}
                >
                  <option value="selected">{monthLabel} Only</option>
                  <option value="all">All Historical Records</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className={`px-3 py-1.5 ${inputBg} border rounded-xl text-xs`}
                >
                  <option value="ALL">All Status</option>
                  <option value="On-Time">On-Time</option>
                  <option value="Late">Late</option>
                  <option value="Half Day">Half Day</option>
                  <option value="Early Departure">Early Departure</option>
                  <option value="Check-Out">Check-Out</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportAttendanceCsv}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-1.5 px-3 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearLogs}
                  className={`text-xs font-bold py-1.5 px-3 rounded-xl transition-all border flex items-center gap-1.5 cursor-pointer ${
                    isLight
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                      : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border-rose-500/30'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            {/* Master Table */}
            <div className={`overflow-x-auto rounded-2xl border max-h-96 ${isLight ? 'border-slate-200' : 'border-slate-800/40'}`}>
              <table className="w-full text-left border-collapse text-xs">
                <thead className={`font-bold uppercase tracking-wider text-[11px] sticky top-0 z-10 ${
                  isLight ? 'bg-slate-100 text-slate-700 border-b border-slate-200' : 'bg-slate-800/50 text-slate-400'
                }`}>
                  <tr>
                    <th className="p-3">Timestamp</th>
                    <th className="p-3">Employee Name</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Shift Timing</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Distance</th>
                    <th className="p-3">Verification</th>
                    <th className="p-3 text-right">Admin Override</th>
                  </tr>
                </thead>
                <tbody className={`divide-y font-medium ${isLight ? 'divide-slate-200' : 'divide-slate-800/30'}`}>
                  {filteredMasterLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className={`p-8 text-center ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        No attendance records match your search filter.
                      </td>
                    </tr>
                  ) : (
                    filteredMasterLogs.map((log) => {
                      const isLate = log.status === 'Late';
                      const isHalfDay = log.status === 'Half Day' || log.isHalfDay;
                      const isEarly = log.status === 'Early Departure';
                      const isCheckOut = log.type === 'Check-Out' && !isHalfDay && !isEarly;
                      const isEditingThis = editingLogId === log.id;
                      return (
                        <tr key={log.id} className={`transition-colors ${isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/20'}`}>
                          <td className={`p-3 font-mono tabular-nums ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                            {isEditingThis ? (
                              <input
                                type="text"
                                value={editingLogTime}
                                onChange={(e) => setEditingLogTime(e.target.value)}
                                placeholder="e.g. 12:30 PM"
                                className={`px-2 py-1 border rounded text-xs font-mono tabular-nums w-28 ${
                                  isLight ? 'bg-white border-cyan-500 text-cyan-800' : 'bg-slate-900 border-cyan-500/50 text-cyan-300'
                                }`}
                              />
                            ) : (
                              <div>
                                <span>{log.timestamp}</span>
                                {log.adminCorrectionNote && (
                                  <div className={`text-[9px] font-sans italic ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
                                    {log.adminCorrectionNote}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className={`p-3 font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                            {log.empName}{' '}
                            <span className={`font-mono text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>({log.empId})</span>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                              isLight ? 'bg-cyan-50 text-cyan-700 border-cyan-200' : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'
                            }`}>
                              {log.dept}
                            </span>
                          </td>
                          <td className={`p-3 font-mono tabular-nums ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>{log.shiftTiming}</td>
                          <td className="p-3">
                            {isEditingThis ? (
                              <select
                                value={editingLogStatus}
                                onChange={(e) => setEditingLogStatus(e.target.value as AttendanceLog['status'])}
                                className={`px-2 py-1 border rounded text-xs ${
                                  isLight ? 'bg-white border-cyan-500 text-slate-900' : 'bg-slate-900 border-cyan-500/50 text-slate-200'
                                }`}
                              >
                                <option value="On-Time">On-Time</option>
                                <option value="Late">Late</option>
                                <option value="Half Day">Half Day</option>
                                <option value="Early Departure">Early Departure</option>
                                <option value="Check-Out">Check-Out</option>
                              </select>
                            ) : (
                              <div className="flex flex-col gap-0.5">
                                <span
                                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold w-fit border ${
                                    isHalfDay
                                      ? (isLight ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/25 text-amber-300 border-amber-500/40 shadow-sm')
                                      : isEarly
                                      ? (isLight ? 'bg-orange-50 text-orange-800 border-orange-300' : 'bg-orange-500/25 text-orange-300 border-orange-500/40 shadow-sm')
                                      : isLate
                                      ? (isLight ? 'bg-yellow-50 text-yellow-800 border-yellow-300' : 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30')
                                      : isCheckOut
                                      ? (isLight ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-rose-500/20 text-rose-300 border-rose-500/30')
                                      : (isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30')
                                  }`}
                                >
                                  {log.status}
                                </span>
                                {log.departureReason && (
                                  <span className={`text-[10px] italic ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                                    Reason: {log.departureReason}
                                    {log.earlyDepartureMinutes ? ` (${log.earlyDepartureMinutes}m early)` : ''}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className={`p-3 font-mono tabular-nums ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>{log.distance}</td>
                          <td className="p-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`font-bold inline-flex items-center gap-1 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Verified</span>
                              </span>
                              {log.syncStatus === 'pending' && (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold border ${
                                    isLight ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  }`}
                                  title="Saved locally offline — queued for automatic cloud sync"
                                >
                                  <CloudOff className="w-2.5 h-2.5" />
                                  <span>Pending</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            {isEditingThis ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleManualSaveLogEdit(log.id)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold transition-all cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingLogId(null)}
                                  className={`px-2 py-1 rounded text-[10px] transition-all cursor-pointer ${
                                    isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-800' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                  }`}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLogId(log.id);
                                  const parts = log.timestamp.split(' ');
                                  const timeOnly = parts.length > 1 ? parts.slice(1).join(' ') : '12:30 PM';
                                  setEditingLogTime(timeOnly);
                                  setEditingLogStatus(log.status);
                                }}
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold border inline-flex items-center gap-1 transition-all cursor-pointer ${
                                  isLight
                                    ? 'bg-slate-100 hover:bg-slate-200 text-cyan-700 border-slate-300 hover:border-cyan-500'
                                    : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-slate-700 hover:border-cyan-500/40'
                                }`}
                                title="Admin manual time and status override"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit Time</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* Attendance Late Correction Request Modal */}
      <AttendanceCorrectionModal
        isOpen={isCorrectionModalOpen}
        onClose={() => {
          setIsCorrectionModalOpen(false);
          setSelectedLogForCorrection(null);
        }}
        log={selectedLogForCorrection}
        onSubmitRequest={handleSubmitCorrection}
        theme={theme}
      />

      {/* Early Departure & Half-Day Checkout Modal */}
      {earlyDepartureModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div
            className={`w-full max-w-lg rounded-3xl border shadow-2xl p-6 ${cardBg} space-y-5 animate-in zoom-in-95 duration-200`}
          >
            <div className={`flex items-start justify-between gap-3 border-b pb-4 ${
              isLight ? 'border-slate-200' : 'border-slate-700/40'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
                  isLight ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                }`}>
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                    Early Departure & Shift Check-Out
                  </h3>
                  <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Aap scheduled shift end time se pehle check-out kar rahy hain
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEarlyDepartureModal(null)}
                className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                  isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Shift Diff Details */}
            <div className={`p-3.5 rounded-2xl border space-y-1 text-xs ${
              isLight ? 'bg-amber-50 border-amber-200' : 'bg-amber-500/10 border-amber-500/30'
            }`}>
              <div className={`flex items-center justify-between font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                <span>Scheduled Shift End:</span>
                <span className={`font-mono tabular-nums font-bold ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                  {earlyDepartureModal.shiftEnd}
                </span>
              </div>
              <div className={`flex items-center justify-between font-medium ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                <span>Current Check-Out Time:</span>
                <span className={`font-mono tabular-nums font-bold ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                  {earlyDepartureModal.currentTimeStr}
                </span>
              </div>
              <div className={`flex items-center justify-between font-medium pt-1 border-t ${
                isLight ? 'text-slate-700 border-amber-200' : 'text-slate-300 border-amber-500/20'
              }`}>
                <span className={`font-bold ${isLight ? 'text-amber-800' : 'text-amber-400'}`}>Early Difference:</span>
                <span className={`font-mono tabular-nums font-black ${isLight ? 'text-amber-800' : 'text-amber-400'}`}>
                  {Math.floor(earlyDepartureModal.diffMinutes / 60) > 0
                    ? `${Math.floor(earlyDepartureModal.diffMinutes / 60)} hr `
                    : ''}
                  {earlyDepartureModal.diffMinutes % 60} mins early
                </span>
              </div>
            </div>

            {/* Classification Option */}
            <div className="space-y-2">
              <label className={`text-xs font-bold uppercase tracking-wider block ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Select Attendance Classification:
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setEarlyDepartureModal((prev) => (prev ? { ...prev, status: 'Half Day' } : null))
                  }
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    earlyDepartureModal.status === 'Half Day'
                      ? (isLight
                          ? 'bg-amber-50 border-amber-500 text-slate-900 font-bold ring-2 ring-amber-500/25'
                          : 'bg-amber-500/20 border-amber-500 text-white font-bold ring-2 ring-amber-500/30')
                      : (isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-800/40 border-slate-700/50 text-slate-300 hover:bg-slate-800')
                  }`}
                >
                  <div className={`text-xs font-bold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>🟡 Half Day</div>
                  <div className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Official half day attendance (0.5 day)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setEarlyDepartureModal((prev) =>
                      prev ? { ...prev, status: 'Early Departure' } : null
                    )
                  }
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    earlyDepartureModal.status === 'Early Departure'
                      ? (isLight
                          ? 'bg-orange-50 border-orange-500 text-slate-900 font-bold ring-2 ring-orange-500/25'
                          : 'bg-orange-500/20 border-orange-500 text-white font-bold ring-2 ring-orange-500/30')
                      : (isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-800/40 border-slate-700/50 text-slate-300 hover:bg-slate-800')
                  }`}
                >
                  <div className={`text-xs font-bold ${isLight ? 'text-orange-700' : 'text-orange-400'}`}>🟠 Early Departure</div>
                  <div className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Permitted departure with reason
                  </div>
                </button>
              </div>
            </div>

            {/* Departure Reason Selection */}
            <div className="space-y-2">
              <label className={`text-xs font-bold uppercase tracking-wider block ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Select Departure Reason:
              </label>
              <select
                value={earlyDepartureModal.departureReason}
                onChange={(e) =>
                  setEarlyDepartureModal((prev) =>
                    prev ? { ...prev, departureReason: e.target.value } : null
                  )
                }
                className={`w-full px-3.5 py-2.5 ${inputBg} border rounded-2xl text-xs font-medium focus:outline-none`}
              >
                <option value="Personal Emergency">Personal Emergency / Urgent Family Matter</option>
                <option value="Medical / Health Issue">Medical / Illness / Doctor Appointment</option>
                <option value="Admin Approved">Approved by Admin (Zohaib Anwar)</option>
                <option value="Official Clinic Duty">Official Clinic Errand / Field Visit</option>
                <option value="Work Completed">Therapy Sessions Completed Early</option>
                <option value="Transport Issue">Transport / Commute Constraints</option>
                <option value="Other">Other Specific Reason</option>
              </select>
            </div>

            {/* Custom Notes */}
            <div className="space-y-2">
              <label className={`text-xs font-bold uppercase tracking-wider block ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Additional Note / Remarks (Optional):
              </label>
              <input
                type="text"
                value={earlyDepartureModal.customNote}
                onChange={(e) =>
                  setEarlyDepartureModal((prev) =>
                    prev ? { ...prev, customNote: e.target.value } : null
                  )
                }
                placeholder="e.g. Inquired with Admin Zohaib at 2:15 PM"
                className={`w-full px-3.5 py-2.5 ${inputBg} border rounded-2xl text-xs font-medium focus:outline-none`}
              />
            </div>

            {/* Actions */}
            <div className={`flex items-center justify-end gap-3 pt-2 border-t ${
              isLight ? 'border-slate-200' : 'border-slate-700/40'
            }`}>
              <button
                type="button"
                onClick={() => setEarlyDepartureModal(null)}
                className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-colors cursor-pointer ${
                  isLight ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmEarlyCheckout}
                className="px-5 py-2.5 rounded-2xl text-xs font-black bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm {earlyDepartureModal.status} Check-Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
