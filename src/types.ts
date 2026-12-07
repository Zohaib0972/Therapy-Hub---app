export type UserRole = 'admin' | 'staff' | 'management' | 'parent';

export type StaffCategory = 'therapist' | 'management' | 'admin' | 'parent';

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export interface DayInfo {
  key: DayKey;
  label: string;
  shortLabel: string;
}

export const DAYS_LIST: DayInfo[] = [
  { key: 'mon', label: 'Monday', shortLabel: 'Mon' },
  { key: 'tue', label: 'Tuesday', shortLabel: 'Tue' },
  { key: 'wed', label: 'Wednesday', shortLabel: 'Wed' },
  { key: 'thu', label: 'Thursday', shortLabel: 'Thu' },
  { key: 'fri', label: 'Friday', shortLabel: 'Fri' },
  { key: 'sat', label: 'Saturday', shortLabel: 'Sat' },
];

// Clinic Branches Definition (Johar Branch is the Main Branch)
export type BranchId = 'johar' | 'pechs' | 'all';

export interface ClinicBranch {
  id: 'johar' | 'pechs';
  name: string;
  shortName: string;
  fullName: string;
  campusName: string;
  isMain: boolean;
  tag: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  lat: number;
  lng: number;
  radius: number;
}

export const CLINIC_BRANCHES: ClinicBranch[] = [
  {
    id: 'johar',
    name: 'Johar Branch (Main Branch)',
    shortName: 'Johar (Main)',
    fullName: 'Gulistan-e-Johar Campus (Main Branch & Head Office)',
    campusName: 'Gulistan-e-Johar Campus',
    isMain: true,
    tag: 'Main Branch',
    city: 'Karachi',
    address: 'Block 13, Gulistan-e-Johar, Karachi',
    phone: '+92 300 1234567',
    email: 'johar.main@therapyhub.pk',
    lat: 24.9142,
    lng: 67.1265,
    radius: 200,
  },
  {
    id: 'pechs',
    name: 'PECHS Branch',
    shortName: 'PECHS',
    fullName: 'PECHS Campus',
    campusName: 'PECHS Campus',
    isMain: false,
    tag: 'Branch Campus',
    city: 'Karachi',
    address: 'Block 2, PECHS, Karachi',
    phone: '+92 300 7654321',
    email: 'pechs@therapyhub.pk',
    lat: 24.86450253995012,
    lng: 67.05954807424177,
    radius: 150,
  },
];

export const MAIN_BRANCH = CLINIC_BRANCHES[0]; // Johar Branch is the Main Branch

export function normalizeBranchId(branchName?: string): 'johar' | 'pechs' {
  if (!branchName) return 'johar';
  const lower = branchName.toLowerCase();
  if (lower.includes('pechs')) return 'pechs';
  return 'johar'; // Default to Johar (Main Branch)
}

export function isZohaibAdmin(user?: UserAccount | null): boolean {
  if (!user) return false;
  const username = (user.username || '').toLowerCase().trim();
  const name = (user.name || '').toLowerCase().trim();
  return username === 'zohaib' || name.includes('zohaib');
}

export function getBranchDisplayName(branchIdOrName?: string): string {
  if (!branchIdOrName) return 'Johar Branch (Main Branch)';
  const lower = branchIdOrName.toLowerCase();
  if (lower === 'pechs' || lower.includes('pechs')) return 'PECHS Branch';
  if (lower === 'all') return 'All Branches';
  return 'Johar Branch (Main Branch)';
}

export interface UserPermissions {
  canAccessAttendance?: boolean;        // "My Attendance" (Staff GPS & Timesheet)
  canAccessPatientAttendance?: boolean; // Patient register
  canAccessMessages?: boolean;          // Live Staff Chat
  canAccessDocuments?: boolean;         // Files & Documents Hub
  canEditSchedule?: boolean;            // Edit / Add slots
}

export interface UserAccount {
  id?: string;
  username: string;
  name: string;
  pass: string;
  role: UserRole;
  category?: StaffCategory;
  customRoleName?: string;
  title: string;
  staffKey: string; // "ALL" for admins, TherapistSchedule.key for therapists, or GRN for parents
  grn?: string; // General Registration Number e.g. GR-1001 for parent/client accounts
  studentName?: string; // Linked student/child name for parent portal
  guardianName?: string;
  parentPhone?: string;
  passwordChangedAt?: string;
  avatarInitials?: string;
  dept?: string;
  shiftStart?: string;
  shiftEnd?: string;
  branch?: string;
  phone?: string;
  email?: string;
  slotDuration?: number;
  permissions?: UserPermissions;
  hasBiometricsEnabled?: boolean;
  biometricRegisteredAt?: string;
}

export interface SlotOffStatus {
  isOff: boolean;
  reason?: string;
  date?: string; // YYYY-MM-DD when marked off
  markedBy?: string;
  markedAt?: string;
}

export type RecordSyncStatus = 'pending' | 'synced' | 'failed';

export interface ScheduleSlot {
  id: string;
  time: string;
  isBreak: boolean;
  mon: string;
  tue: string;
  wed: string;
  thu: string;
  fri: string;
  sat: string;
  dayTimes?: Partial<Record<DayKey, string>>;
  dayGrns?: Partial<Record<DayKey, string>>; // Optional explicit GRN mapping per cell
  slotOffStatus?: Partial<Record<DayKey, SlotOffStatus>>;
  syncStatus?: RecordSyncStatus;
  updatedAt?: string;
}

export interface TherapistSchedule {
  key: string;
  title: string;
  shift: string;
  slots: ScheduleSlot[];
  branch?: string;
  department?: string;
}

export type ScheduleMap = Record<string, TherapistSchedule>;

export type PortalTheme =
  | 'executive'       // Midnight Executive (Slate Navy & Cyan)
  | 'clinical-light'  // Hospital Pure Light (Clean White EHR)
  | 'warm-linen'      // Warm Editorial Linen (Calming Warm Ivory & Sage)
  | 'emerald'         // Emerald Health (Forest Green & Mint)
  | 'sapphire'        // Royal Sapphire (Electric Indigo & Cobalt)
  | 'amethyst'        // Amethyst Luxury (Deep Violet & Rose Gold)
  | 'nordic'          // Nordic Frost (Cool Slate Gray & Ice Blue)
  | 'obsidian';       // Obsidian OLED & Amber (High-Contrast Minimal Dark)

export type BorderStyle = 'refined' | 'grid' | 'minimal';

export type ActivePortalTab = 'schedules' | 'attendance' | 'patient-attendance' | 'waitlist' | 'messages' | 'documents' | 'erp' | 'receipts';

// Official Dual Receipt (2-in-1) & GRN Client Registry Types
export interface ReceiptTimetableRow {
  id: string;
  sessionType: string;
  therapistName: string;
  scheduledDays: string;
  timings: string;
}

export interface DualReceiptRecord {
  id: string;
  grn: string; // Primary General Registration Number e.g. 'GR-1001'
  receiptNo: string; // Mirrored to GRN for legacy compatibility
  date: string;
  prefix?: string; // 'Mr.' | 'Ms.' | 'Master' | 'Baby' | 'Dr.' | 'Mrs.'
  receivedFrom: string; // Guardian / Billing Name or Client Name
  studentName?: string; // Child / Student Name if distinct from guardian
  parentPhone?: string; // Parent WhatsApp / Mobile Contact
  billingMonth?: string; // e.g. 'September 2026'
  amountPaid: string; // e.g. 'Rs. 60,000/-'
  paymentMode: string; // 'Cash' | 'Bank Transfer' | 'JazzCash' | 'EasyPaisa' | 'Card' | 'Cheque'
  description: string; // 'Therapy Fee (24 Sessions / Month)'
  branchId?: 'johar' | 'pechs';
  branchName: string; // 'THERAPY HUB'
  branchSubtitle: string; // 'P.E.C.H.S Branch, Karachi | Professional Therapy & Rehabilitation Services'
  sessionTimetable: ReceiptTimetableRow[];
  bankName: string;
  accTitle: string;
  accountNo: string;
  iban: string;
  contactNo: string;
  stampText: string;
  signatureTitle: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ClientProfile {
  grn: string;
  studentName: string;
  guardianName: string;
  prefix?: string;
  phone: string;
  branch: 'johar' | 'pechs';
  branchName?: string;
  sessionTimetable: ReceiptTimetableRow[];
  latestReceiptId?: string;
  latestBillingMonth?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicAnnouncement {
  id: string;
  title: string;
  message: string;
  category: 'Holiday Alert' | 'Timing Change' | 'Center Notice' | 'Event';
  branch: BranchId; // 'johar' | 'pechs' | 'all'
  priority: 'normal' | 'urgent';
  createdAt: string;
  createdBy: string;
  isActive: boolean;
}

export interface ClientScheduleSessionItem {
  id: string;
  source: 'live-roster' | 'receipt-timetable';
  therapistName: string;
  sessionType: string;
  daysLabel: string;
  dayKey?: DayKey;
  timing: string;
  branch: string;
  status: 'Scheduled' | 'OFF / Absent' | 'Rescheduled';
  offReason?: string;
  offDate?: string;
}

// Mini ERP Types for Admin & Higher Authorities
export interface ErpInvoice {
  id: string;
  invoiceNumber: string;
  patientName: string;
  grn?: string;
  mrNumber: string;
  branch: 'johar' | 'pechs';
  service: string;
  amount: number;
  paidAmount: number;
  status: 'paid' | 'partial' | 'unpaid';
  paymentMethod: 'Cash' | 'Bank Transfer' | 'EasyPaisa' | 'JazzCash' | 'Card';
  therapist: string;
  date: string;
  notes?: string;
}

export interface ErpExpense {
  id: string;
  voucherNumber: string;
  category: 'Utilities & Bills' | 'Sensory Gym & Equipment' | 'Rent & Premises' | 'Staff Refreshments' | 'Cleaning & Hygiene' | 'Clinical Assessment Tools' | 'Miscellaneous';
  title: string;
  branch: 'johar' | 'pechs';
  amount: number;
  date: string;
  paidTo: string;
  approvedBy: string;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'Cheque';
  receiptRef?: string;
}

export interface ErpInventoryItem {
  id: string;
  name: string;
  category: 'Sensory Integration' | 'Speech & Language' | 'Physical Therapy' | 'Clinical Stationery' | 'Electronics & IT';
  branch: 'johar' | 'pechs';
  quantity: number;
  unit: string;
  minThreshold: number;
  unitCost: number;
  condition: 'Optimal' | 'Requires Service' | 'Damaged' | 'Low Stock';
  lastRestocked: string;
}

export interface ErpPayrollRecord {
  id: string;
  staffUsername: string;
  staffName: string;
  role: string;
  branch: 'johar' | 'pechs';
  month: string;
  baseSalary: number;
  sessionsBonus: number;
  deductions: number;
  netSalary: number;
  status: 'Paid' | 'Processing' | 'Pending';
  paymentDate?: string;
}

export interface FilterState {
  searchQuery: string;
  dayFilter: 'all' | DayKey;
  slotType: 'all' | 'sessions' | 'breaks';
}

// Attendance Portal Types
export interface GeofenceConfig {
  lat: number;
  lng: number;
  radius: number; // In meters
  officeName?: string;
  enforceGeofence?: boolean;
  mode?: 'strict' | 'flexible' | 'testing';
}

export interface AttendanceLog {
  id: string;
  timestamp: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  month: string; // YYYY-MM
  empId: string;
  empName: string;
  dept: string;
  shiftTiming: string;
  type: 'Check-In' | 'Check-Out';
  status: 'On-Time' | 'Late' | 'Check-Out' | 'Half Day' | 'Early Departure';
  departureReason?: string;
  earlyDepartureMinutes?: number;
  isHalfDay?: boolean;
  distance: string;
  coords: string;
  verified: boolean;
  correctionStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  correctionRequestedTime?: string;
  correctionReason?: string;
  adjustedByAdmin?: string;
  originalTimeBeforeAdjustment?: string;
  requestedTime?: string;
  correctionRequestedAt?: string;
  correctedTimestamp?: string;
  adminCorrectionNote?: string;
  syncStatus?: RecordSyncStatus;
  updatedAt?: string;
}

// Attendance Time Correction Request
export interface AttendanceCorrectionRequest {
  id: string;
  logId?: string;
  empId: string;
  empName: string;
  dept?: string;
  date: string;
  originalTime: string;
  requestedTime: string;
  shiftTiming: string;
  reason: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

// Live Messaging System
export interface ChatMessage {
  id: string;
  senderUsername: string;
  senderName: string;
  senderRole: UserRole;
  senderDept?: string;
  recipient: 'admin' | 'all' | string; // 'admin' = sent by therapist to admin; 'all' = broadcast announcement; string = 1-on-1 private to therapist username
  recipientName?: string;
  text: string;
  timestamp: string; // ISO
  timeFormatted: string; // e.g. "10:45 AM"
  readBy: string[]; // usernames who have read
  isUrgent?: boolean;
}

// File Sharing & Documents Hub
export type DocumentFileType = 'excel' | 'word' | 'image' | 'pdf' | 'powerpoint' | 'other';
export type DocumentCategory =
  | 'Progress Report'
  | 'Assessment'
  | 'Treatment Plan'
  | 'Prescription / Note'
  | 'Administrative / Form'
  | 'Official Notice'
  | 'Other';

export interface SharedDocument {
  id: string;
  title: string;
  fileName: string;
  fileSize: number; // in bytes
  fileType: DocumentFileType;
  mimeType: string;
  dataUrl: string; // Base64 or Data URL
  uploadedByUsername: string;
  uploadedByName: string;
  uploadedByRole: UserRole;
  uploadedByDept?: string;
  uploadedAt: string; // ISO
  formattedDate: string;
  category: DocumentCategory;
  recipient: 'admin' | 'all' | string; // 'admin' = directly to Zohaib/Admin; 'all' = broadcast to staff; or specific user
  recipientName?: string;
  notes?: string;
  downloadCount?: number;
}

// Patient Attendance Types
export type PatientAttendanceStatus = 'present' | 'absent' | 'excused' | 'unmarked';

export interface PatientAttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  dayKey: DayKey;
  patientName: string;
  therapistKey: string;
  therapistName: string;
  department: string;
  branch?: string;
  timeSlot: string;
  status: PatientAttendanceStatus;
  notes?: string;
  markedAt?: string;
  markedBy?: string;
  addedBy?: string;
  addedAt?: string;
  isCustomOrExtra?: boolean;
  isRemoved?: boolean;
  removedBy?: string;
  removedAt?: string;
  lastModifiedBy?: string;
  syncStatus?: RecordSyncStatus;
  updatedAt?: string;
}

// Patient Waitlist Types
export type WaitlistCategory =
  | 'Speech Therapy'
  | 'Occupational Therapy'
  | 'Sensory Integration'
  | 'Behavioral Therapy'
  | 'Physiotherapy'
  | 'Psychology'
  | 'General Consultation';

export type WaitlistPriority = 'Urgent' | 'Standard' | 'Flexible';
export type WaitlistStatus = 'waiting' | 'scheduled' | 'cancelled';

export interface WaitlistEntry {
  id: string;
  patientName: string;
  age?: string;
  contactNumber?: string;
  guardianName?: string;
  category: WaitlistCategory;
  priority: WaitlistPriority;
  branch?: string;
  preferredTherapistKey?: string; // 'any' or specific therapist key
  preferredTherapistName?: string;
  preferredDays?: DayKey[]; // e.g. ['mon', 'wed', 'fri']
  preferredTime?: string; // e.g. "Morning", "Evening", or "03:00 PM - 03:45 PM"
  notes?: string;
  registeredAt: string; // ISO date string
  registeredBy: string; // Admin username
  registeredByName: string;
  status: WaitlistStatus;
  assignedSlotInfo?: {
    therapistKey: string;
    therapistName: string;
    day: DayKey;
    time: string;
    slotId: string;
    assignedAt: string;
    assignedBy: string;
  };
}

export interface AuditLogEntry {
  id: string;
  timestamp: string; // ISO string
  formattedTime: string; // e.g. "04:30 PM, Sep 16"
  userName: string; // Name of person who made change (e.g. "Zohaib Anwar")
  userEmail?: string;
  userRole: UserRole;
  userDept?: string;
  actionType:
    | 'SCHEDULE_CHANGE'
    | 'TIMING_CHANGE'
    | 'PATIENT_STATUS'
    | 'PATIENT_ADDED'
    | 'PATIENT_REMOVED'
    | 'STAFF_UPDATE'
    | 'BATCH_ACTION'
    | 'WAITLIST_ADD'
    | 'WAITLIST_UPDATE'
    | 'WAITLIST_ASSIGN'
    | 'WAITLIST_REMOVE';
  title: string;
  details: string;
  entityName?: string;
  therapistKey?: string;
}

export type SyncQueueEntityType = 'staff_attendance' | 'patient_attendance' | 'slot_schedule';
export type SyncQueueAction = 'create' | 'update' | 'delete';

export interface SyncQueueItem {
  id: string; // Client-generated UUID
  entityType: SyncQueueEntityType;
  action: SyncQueueAction;
  recordId: string; // Unique ID (UUID or deterministic composite key) of the mutated entity
  therapistKey?: string; // Relevant for slot_schedule operations
  payload: any;
  auditEntry?: AuditLogEntry;
  modifiedBy?: string;
  timestamp: number; // Epoch ms for chronological ordering
  createdAtIso: string;
  syncStatus: RecordSyncStatus;
  retryCount: number;
  syncedAtIso?: string;
  lastError?: string;
}
