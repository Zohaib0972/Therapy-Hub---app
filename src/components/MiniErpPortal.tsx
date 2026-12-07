import React, { useState, useMemo } from 'react';
import {
  DollarSign,
  TrendingUp,
  CreditCard,
  Receipt,
  FileText,
  Boxes,
  Users,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  Printer,
  Trash2,
  Download,
  ArrowUpRight,
  ArrowDownRight,
  Building2,
  Star,
  ShieldCheck,
  ShieldAlert,
  Wallet,
  Sparkles,
  PieChart as PieIcon,
  Tag,
  Calendar,
  X,
  RefreshCw,
  Layers,
  ChevronDown,
} from 'lucide-react';
import {
  UserAccount,
  BranchId,
  PortalTheme,
  ErpInvoice,
  ErpExpense,
  ErpInventoryItem,
  ErpPayrollRecord,
  CLINIC_BRANCHES,
} from '../types';
import { DualReceiptModal } from './DualReceiptModal';
import { generateUUID } from '../utils/offlineStorage';

interface MiniErpPortalProps {
  currentUser: UserAccount;
  activeBranch: BranchId;
  theme?: PortalTheme;
  onShowToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onRequestConfirm?: (title: string, message: string, onConfirm: () => void) => void;
}

// Initial seed data for Therapy Hub Mini ERP
const INITIAL_INVOICES: ErpInvoice[] = [
  {
    id: 'INV-1001',
    invoiceNumber: 'TH-INV-2026-089',
    patientName: 'Muhammad Hamza (Pediatric OT)',
    grn: 'GR-1001',
    mrNumber: 'GR-1001',
    branch: 'johar',
    service: 'Occupational Therapy (Sensory)',
    amount: 18000,
    paidAmount: 18000,
    status: 'paid',
    paymentMethod: 'Bank Transfer',
    therapist: 'MS SHAWANA',
    date: '2026-09-22',
    notes: 'Monthly package 8 sessions paid in advance.',
  },
  {
    id: 'INV-1002',
    invoiceNumber: 'TH-INV-2026-090',
    patientName: 'Ayaan Ahmed (Speech Therapy)',
    grn: 'GR-1002',
    mrNumber: 'GR-1002',
    branch: 'johar',
    service: 'Speech & Language Therapy',
    amount: 15000,
    paidAmount: 15000,
    status: 'paid',
    paymentMethod: 'Cash',
    therapist: 'MS MARYAM',
    date: '2026-09-22',
    notes: 'Weekly 2 sessions regular slot.',
  },
  {
    id: 'INV-1003',
    invoiceNumber: 'TH-INV-2026-091',
    patientName: 'Zainab Fatima (Initial Assessment)',
    grn: 'GR-1003',
    mrNumber: 'GR-1003',
    branch: 'pechs',
    service: 'Clinical Assessment & Evaluation',
    amount: 6500,
    paidAmount: 6500,
    status: 'paid',
    paymentMethod: 'JazzCash',
    therapist: 'MS MAHNOOR',
    date: '2026-09-23',
    notes: 'Baseline sensory profile assessment completed.',
  },
  {
    id: 'INV-1004',
    invoiceNumber: 'TH-INV-2026-092',
    patientName: 'Syed Rayan (ABA & Behavioral)',
    grn: 'GR-1004',
    mrNumber: 'GR-1004',
    branch: 'pechs',
    service: 'Behavioral & OT Integration',
    amount: 22000,
    paidAmount: 12000,
    status: 'partial',
    paymentMethod: 'EasyPaisa',
    therapist: 'MS ALIZEH',
    date: '2026-09-23',
    notes: 'Remaining 10,000 PKR due next Tuesday.',
  },
  {
    id: 'INV-1005',
    invoiceNumber: 'TH-INV-2026-093',
    patientName: 'Eshal Farooq (Physiotherapy)',
    grn: 'GR-1005',
    mrNumber: 'GR-1005',
    branch: 'johar',
    service: 'Pediatric Physiotherapy',
    amount: 14000,
    paidAmount: 0,
    status: 'unpaid',
    paymentMethod: 'Cash',
    therapist: 'MS HIRA',
    date: '2026-09-24',
    notes: 'Awaiting guardian payment on Thursday session.',
  },
  {
    id: 'INV-1006',
    invoiceNumber: 'TH-INV-2026-094',
    patientName: 'Mustafa Ali (Speech Assessment)',
    grn: 'GR-1006',
    mrNumber: 'GR-1006',
    branch: 'johar',
    service: 'Speech & Language Therapy',
    amount: 16000,
    paidAmount: 16000,
    status: 'paid',
    paymentMethod: 'Bank Transfer',
    therapist: 'MS SANA',
    date: '2026-09-24',
    notes: 'Meezan Bank online transfer confirmed.',
  },
];

const INITIAL_EXPENSES: ErpExpense[] = [
  {
    id: 'EXP-101',
    voucherNumber: 'VCH-2026-041',
    category: 'Utilities & Bills',
    title: 'K-Electric Commercial Power Bill - Johar Main',
    branch: 'johar',
    amount: 48500,
    date: '2026-09-18',
    paidTo: 'K-Electric Limited',
    approvedBy: 'Zohaib Anwar (Lead Admin)',
    paymentMethod: 'Bank Transfer',
    receiptRef: 'KE-992140',
  },
  {
    id: 'EXP-102',
    voucherNumber: 'VCH-2026-042',
    category: 'Sensory Gym & Equipment',
    title: 'Therapy Vestibule Swings & Heavy Carabiners Replacement',
    branch: 'johar',
    amount: 24000,
    date: '2026-09-19',
    paidTo: 'Precision Sensory Tech',
    approvedBy: 'Zohaib Anwar',
    paymentMethod: 'Cash',
    receiptRef: 'INV-PST-81',
  },
  {
    id: 'EXP-103',
    voucherNumber: 'VCH-2026-043',
    category: 'Rent & Premises',
    title: 'PECHS Campus Monthly Premises Maintenance & Generators',
    branch: 'pechs',
    amount: 35000,
    date: '2026-09-20',
    paidTo: 'Al-Madina Facility Services',
    approvedBy: 'Executive Administration',
    paymentMethod: 'Bank Transfer',
    receiptRef: 'VCH-AM-209',
  },
  {
    id: 'EXP-104',
    voucherNumber: 'VCH-2026-044',
    category: 'Clinical Assessment Tools',
    title: 'CARS-2 Assessment Booklets & Speech Articulation Cards',
    branch: 'pechs',
    amount: 18500,
    date: '2026-09-21',
    paidTo: 'Clinical Publishers Pakistan',
    approvedBy: 'Admin Officer 02',
    paymentMethod: 'Cash',
    receiptRef: 'CP-PK-551',
  },
  {
    id: 'EXP-105',
    voucherNumber: 'VCH-2026-045',
    category: 'Staff Refreshments',
    title: 'Monthly Staff Tea, Refreshments & Water Dispensers (Johar Main)',
    branch: 'johar',
    amount: 12500,
    date: '2026-09-23',
    paidTo: 'Daily Fresh Traders',
    approvedBy: 'Zohaib Anwar',
    paymentMethod: 'Cash',
    receiptRef: 'DF-0914',
  },
];

const INITIAL_INVENTORY: ErpInventoryItem[] = [
  {
    id: 'INV-ITEM-1',
    name: 'Suspended Sensory Hammock & Bolster Swing',
    category: 'Sensory Integration',
    branch: 'johar',
    quantity: 4,
    unit: 'Sets',
    minThreshold: 2,
    unitCost: 18000,
    condition: 'Optimal',
    lastRestocked: '2026-09-01',
  },
  {
    id: 'INV-ITEM-2',
    name: 'Sensory Therapy Putty (Soft, Med, Firm Pack)',
    category: 'Sensory Integration',
    branch: 'johar',
    quantity: 14,
    unit: 'Tubs',
    minThreshold: 5,
    unitCost: 1200,
    condition: 'Optimal',
    lastRestocked: '2026-09-10',
  },
  {
    id: 'INV-ITEM-3',
    name: 'Chewy Tubes Sensory Oral Motor Tools (P & Q)',
    category: 'Speech & Language',
    branch: 'pechs',
    quantity: 3,
    unit: 'Packs',
    minThreshold: 4,
    unitCost: 2500,
    condition: 'Low Stock',
    lastRestocked: '2026-08-15',
  },
  {
    id: 'INV-ITEM-4',
    name: 'Gross Motor Physio Peanut Balls (65cm & 75cm)',
    category: 'Physical Therapy',
    branch: 'johar',
    quantity: 6,
    unit: 'Units',
    minThreshold: 2,
    unitCost: 4500,
    condition: 'Optimal',
    lastRestocked: '2026-09-05',
  },
  {
    id: 'INV-ITEM-5',
    name: 'CARS-2 Childhood Autism Rating Protocols',
    category: 'Clinical Stationery',
    branch: 'pechs',
    quantity: 2,
    unit: 'Protocols',
    minThreshold: 3,
    unitCost: 5500,
    condition: 'Low Stock',
    lastRestocked: '2026-08-20',
  },
  {
    id: 'INV-ITEM-6',
    name: 'Weighted Sensory Shoulder Wraps & Vests (3kg)',
    category: 'Sensory Integration',
    branch: 'pechs',
    quantity: 5,
    unit: 'Pieces',
    minThreshold: 2,
    unitCost: 6000,
    condition: 'Optimal',
    lastRestocked: '2026-09-12',
  },
];

const INITIAL_PAYROLL: ErpPayrollRecord[] = [
  {
    id: 'PAY-01',
    staffUsername: 'shawana',
    staffName: 'Ms. Shawana (Senior OT)',
    role: 'Occupational Therapist',
    branch: 'johar',
    month: 'September 2026',
    baseSalary: 75000,
    sessionsBonus: 18000,
    deductions: 0,
    netSalary: 93000,
    status: 'Paid',
    paymentDate: '2026-09-20',
  },
  {
    id: 'PAY-02',
    staffUsername: 'maryam',
    staffName: 'Ms. Maryam (Lead SLT)',
    role: 'Speech Language Pathologist',
    branch: 'johar',
    month: 'September 2026',
    baseSalary: 72000,
    sessionsBonus: 15000,
    deductions: 1500,
    netSalary: 85500,
    status: 'Paid',
    paymentDate: '2026-09-20',
  },
  {
    id: 'PAY-03',
    staffUsername: 'mahnoor',
    staffName: 'Ms. Mahnoor (OT Specialist)',
    role: 'Occupational Therapist',
    branch: 'pechs',
    month: 'September 2026',
    baseSalary: 68000,
    sessionsBonus: 12000,
    deductions: 0,
    netSalary: 80000,
    status: 'Processing',
  },
  {
    id: 'PAY-04',
    staffUsername: 'alizeh',
    staffName: 'Ms. Alizeh (Special Educator)',
    role: 'Child Rehabilitation Specialist',
    branch: 'pechs',
    month: 'September 2026',
    baseSalary: 65000,
    sessionsBonus: 8000,
    deductions: 0,
    netSalary: 73000,
    status: 'Pending',
  },
];

export const MiniErpPortal: React.FC<MiniErpPortalProps> = ({
  currentUser,
  activeBranch,
  theme,
  onShowToast,
  onRequestConfirm,
}) => {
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
    ? 'bg-[#061e18]/95 border-[#15463b] text-emerald-50 shadow-xl'
    : isSapphire
    ? 'bg-[#081335]/95 border-indigo-950/80 text-indigo-50 shadow-xl'
    : isAmethyst
    ? 'bg-[#150a24]/95 border-purple-950/80 text-purple-50 shadow-xl'
    : isNordic
    ? 'bg-[#151f30]/95 border-slate-700/60 text-slate-100 shadow-xl'
    : 'bg-slate-900/95 border-slate-800 text-white shadow-xl';

  const innerBoxBg = isWarmLinen
    ? 'bg-[#f4f1ea] border-[#e2ddd1] text-stone-800'
    : isLight
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : isObsidian
    ? 'bg-black border-neutral-800 text-neutral-200'
    : isEmerald
    ? 'bg-[#03130f] border-[#15463b]/70 text-emerald-100'
    : isSapphire
    ? 'bg-[#060c20] border-indigo-900/40 text-indigo-100'
    : isAmethyst
    ? 'bg-[#0e071a] border-purple-900/40 text-purple-100'
    : isNordic
    ? 'bg-[#0d1624] border-slate-700/40 text-slate-100'
    : 'bg-slate-950 border-slate-800 text-white';

  const inputClass = isWarmLinen
    ? 'bg-white border-[#dcd7cb] text-stone-900 placeholder:text-stone-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600'
    : isLight
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500'
    : isObsidian
    ? 'bg-black border-neutral-800 text-neutral-100 placeholder:text-neutral-500 focus:border-amber-400 focus:ring-1 focus:ring-amber-400'
    : isEmerald
    ? 'bg-[#041410] border-[#15463b] text-emerald-100 placeholder:text-emerald-700 focus:border-emerald-400'
    : isSapphire
    ? 'bg-[#060d24] border-indigo-800/60 text-indigo-100 placeholder:text-indigo-400 focus:border-cyan-400'
    : isAmethyst
    ? 'bg-[#10081e] border-purple-800/60 text-purple-100 placeholder:text-purple-400 focus:border-pink-400'
    : isNordic
    ? 'bg-[#0e1826] border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-cyan-400'
    : 'bg-slate-950 border-slate-800 text-white placeholder:text-slate-500 focus:border-cyan-500';

  const tableHeaderClass = isLight
    ? 'bg-slate-100 text-slate-700 border-b border-slate-200'
    : 'bg-slate-950/90 text-slate-400 border-b border-slate-800';

  const modalBg = isLight
    ? 'bg-white border-slate-300 text-slate-900 shadow-2xl'
    : 'bg-slate-900 border-slate-800 text-white shadow-2xl';

  const modalBoxClass = isLight
    ? 'bg-white border border-slate-300 text-slate-900 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto'
    : 'bg-slate-900 border border-slate-800 text-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto';

  const modalTitleClass = isLight ? 'text-xl font-black text-slate-900' : 'text-xl font-black text-white';
  const modalSubClass = isLight ? 'text-xs text-slate-600 mt-1' : 'text-xs text-slate-400 mt-1';
  const formLabelClass = isLight ? 'block font-bold mb-1 text-slate-700' : 'block font-bold mb-1 text-slate-300';
  const modalCancelBtn = isLight
    ? 'px-4 py-2.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-300 cursor-pointer'
    : 'px-4 py-2.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer';
  const modalCloseIcon = isLight
    ? 'absolute right-5 top-5 text-slate-400 hover:text-slate-900 p-1 rounded-lg hover:bg-slate-100 cursor-pointer'
    : 'absolute right-5 top-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer';

  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'management';

  // State
  const [erpSubTab, setErpSubTab] = useState<'billing' | 'expenses' | 'inventory' | 'payroll'>('billing');
  const [branchFilter, setBranchFilter] = useState<BranchId>(activeBranch || 'all');
  const [searchQuery, setSearchQuery] = useState('');

  // Persisted state
  const [invoices, setInvoices] = useState<ErpInvoice[]>(() => {
    try {
      const saved =
        localStorage.getItem('th_erp_invoices_v1') ||
        localStorage.getItem('therapy_hub_erp_invoices_v1');
      return saved ? JSON.parse(saved) : INITIAL_INVOICES;
    } catch {
      return INITIAL_INVOICES;
    }
  });

  const [expenses, setExpenses] = useState<ErpExpense[]>(() => {
    try {
      const saved = localStorage.getItem('th_erp_expenses_v1');
      return saved ? JSON.parse(saved) : INITIAL_EXPENSES;
    } catch {
      return INITIAL_EXPENSES;
    }
  });

  const [inventory, setInventory] = useState<ErpInventoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('th_erp_inventory_v1');
      return saved ? JSON.parse(saved) : INITIAL_INVENTORY;
    } catch {
      return INITIAL_INVENTORY;
    }
  });

  const [payroll, setPayroll] = useState<ErpPayrollRecord[]>(() => {
    try {
      const saved = localStorage.getItem('th_erp_payroll_v1');
      return saved ? JSON.parse(saved) : INITIAL_PAYROLL;
    } catch {
      return INITIAL_PAYROLL;
    }
  });

  // Save helpers
  const saveInvoices = (list: ErpInvoice[]) => {
    setInvoices(list);
    try {
      localStorage.setItem('th_erp_invoices_v1', JSON.stringify(list));
    } catch {}
  };

  const saveExpenses = (list: ErpExpense[]) => {
    setExpenses(list);
    try {
      localStorage.setItem('th_erp_expenses_v1', JSON.stringify(list));
    } catch {}
  };

  const saveInventory = (list: ErpInventoryItem[]) => {
    setInventory(list);
    try {
      localStorage.setItem('th_erp_inventory_v1', JSON.stringify(list));
    } catch {}
  };

  const savePayroll = (list: ErpPayrollRecord[]) => {
    setPayroll(list);
    try {
      localStorage.setItem('th_erp_payroll_v1', JSON.stringify(list));
    } catch {}
  };

  // Modals state
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isInventoryModalOpen, setIsInventoryModalOpen] = useState(false);
  const [selectedReceiptToPrint, setSelectedReceiptToPrint] = useState<ErpInvoice | null>(null);
  const [isDualReceiptModalOpen, setIsDualReceiptModalOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<ErpInvoice | null>(null);

  // New Invoice Form
  const [newInvPatient, setNewInvPatient] = useState('');
  const [newInvMr, setNewInvMr] = useState('');
  const [newInvService, setNewInvService] = useState('Occupational Therapy (OT)');
  const [newInvBranch, setNewInvBranch] = useState<'johar' | 'pechs'>('johar');
  const [newInvAmount, setNewInvAmount] = useState('15000');
  const [newInvPaid, setNewInvPaid] = useState('15000');
  const [newInvMethod, setNewInvMethod] = useState<'Cash' | 'Bank Transfer' | 'EasyPaisa' | 'JazzCash' | 'Card'>('Cash');
  const [newInvTherapist, setNewInvTherapist] = useState('MS SHAWANA');
  const [newInvNotes, setNewInvNotes] = useState('');

  // New Expense Form
  const [newExpTitle, setNewExpTitle] = useState('');
  const [newExpCategory, setNewExpCategory] = useState<ErpExpense['category']>('Utilities & Bills');
  const [newExpBranch, setNewExpBranch] = useState<'johar' | 'pechs'>('johar');
  const [newExpAmount, setNewExpAmount] = useState('5000');
  const [newExpPaidTo, setNewExpPaidTo] = useState('');
  const [newExpMethod, setNewExpMethod] = useState<'Cash' | 'Bank Transfer' | 'Cheque'>('Cash');
  const [newExpRef, setNewExpRef] = useState('');

  // New Inventory Form
  const [newInvName, setNewInvName] = useState('');
  const [newInvCategory, setNewInvCategory] = useState<ErpInventoryItem['category']>('Sensory Integration');
  const [newInvLocBranch, setNewInvLocBranch] = useState<'johar' | 'pechs'>('johar');
  const [newInvQty, setNewInvQty] = useState('5');
  const [newInvUnit, setNewInvUnit] = useState('Units');
  const [newInvThreshold, setNewInvThreshold] = useState('2');
  const [newInvCost, setNewInvCost] = useState('3500');

  // ACCESS GUARD: Strict restriction to Admin / Higher Authorities only
  if (!isAdmin) {
    return (
      <div
        className={`p-8 sm:p-12 text-center max-w-xl mx-auto my-12 rounded-3xl border shadow-2xl ${
          isLight
            ? 'bg-white border-rose-200 text-slate-900'
            : 'bg-slate-900/90 border-rose-500/30 text-white'
        }`}
      >
        <div
          className={`w-16 h-16 rounded-3xl border flex items-center justify-center mx-auto mb-4 ${
            isLight
              ? 'bg-rose-50 text-rose-600 border-rose-200'
              : 'bg-rose-500/20 text-rose-400 border-rose-500/30'
          }`}
        >
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className={`text-xl sm:text-2xl font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
          Access Restricted: Higher Authorities Only
        </h2>
        <p className={`text-sm mt-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
          The Therapy Hub Mini ERP System (Patient Billing, Clinic Invoices, Petty Cash Ledger, Inventory, and Staff Payroll) is confidential and restricted strictly to Clinical Directors and Executive Administrators.
        </p>
        <div
          className={`mt-6 p-3 rounded-2xl border text-xs font-mono ${
            isLight
              ? 'bg-slate-50 border-slate-200 text-slate-700'
              : 'bg-slate-950 border-slate-800 text-slate-400'
          }`}
        >
          Current Role:{' '}
          <span className={`font-bold uppercase ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
            {currentUser.role}
          </span>{' '}
          • Staff: {currentUser.name}
        </div>
      </div>
    );
  }

  // Filtered lists
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const matchBranch = branchFilter === 'all' || inv.branch === branchFilter;
      const matchSearch =
        !searchQuery ||
        inv.patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (inv.grn || inv.mrNumber).toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.service.toLowerCase().includes(searchQuery.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [invoices, branchFilter, searchQuery]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const matchBranch = branchFilter === 'all' || exp.branch === branchFilter;
      const matchSearch =
        !searchQuery ||
        exp.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exp.voucherNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exp.paidTo.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exp.category.toLowerCase().includes(searchQuery.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [expenses, branchFilter, searchQuery]);

  const filteredInventory = useMemo(() => {
    return inventory.filter((item) => {
      const matchBranch = branchFilter === 'all' || item.branch === branchFilter;
      const matchSearch =
        !searchQuery ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [inventory, branchFilter, searchQuery]);

  const filteredPayroll = useMemo(() => {
    return payroll.filter((pay) => {
      const matchBranch = branchFilter === 'all' || pay.branch === branchFilter;
      const matchSearch =
        !searchQuery ||
        pay.staffName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        pay.role.toLowerCase().includes(searchQuery.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [payroll, branchFilter, searchQuery]);

  // Financial KPIs
  const kpis = useMemo(() => {
    const totalCollected = invoices
      .filter((i) => branchFilter === 'all' || i.branch === branchFilter)
      .reduce((sum, i) => sum + i.paidAmount, 0);

    const totalInvoiced = invoices
      .filter((i) => branchFilter === 'all' || i.branch === branchFilter)
      .reduce((sum, i) => sum + i.amount, 0);

    const pendingReceivables = totalInvoiced - totalCollected;

    const totalExpenses = expenses
      .filter((e) => branchFilter === 'all' || e.branch === branchFilter)
      .reduce((sum, e) => sum + e.amount, 0);

    const netProfit = totalCollected - totalExpenses;

    const totalPayroll = payroll
      .filter((p) => branchFilter === 'all' || p.branch === branchFilter)
      .reduce((sum, p) => sum + p.netSalary, 0);

    // Johar vs PECHS revenue
    const joharRevenue = invoices.filter((i) => i.branch === 'johar').reduce((sum, i) => sum + i.paidAmount, 0);
    const pechsRevenue = invoices.filter((i) => i.branch === 'pechs').reduce((sum, i) => sum + i.paidAmount, 0);

    return {
      totalCollected,
      totalInvoiced,
      pendingReceivables,
      totalExpenses,
      netProfit,
      totalPayroll,
      joharRevenue,
      pechsRevenue,
    };
  }, [invoices, expenses, payroll, branchFilter]);

  // Handlers
  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(newInvAmount) || 0;
    const paid = Number(newInvPaid) || 0;
    const status: ErpInvoice['status'] = paid >= amount ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

    const resolvedGrn = (newInvMr.trim().toUpperCase().startsWith('GR-')
      ? newInvMr.trim().toUpperCase()
      : newInvMr.trim()
      ? `GR-${newInvMr.trim().replace(/[^0-9]/g, '') || Math.floor(1001 + Math.random() * 900)}`
      : `GR-${Math.floor(1007 + Math.random() * 899)}`);

    const newInvoice: ErpInvoice = {
      id: `INV-${generateUUID().slice(0, 8).toUpperCase()}`,
      invoiceNumber: `TH-INV-2026-${Math.floor(100 + Math.random() * 900)}`,
      patientName: newInvPatient.trim(),
      grn: resolvedGrn,
      mrNumber: resolvedGrn,
      branch: newInvBranch,
      service: newInvService,
      amount,
      paidAmount: paid,
      status,
      paymentMethod: newInvMethod,
      therapist: newInvTherapist,
      date: new Date().toISOString().split('T')[0],
      notes: newInvNotes.trim(),
    };

    saveInvoices([newInvoice, ...invoices]);
    setIsInvoiceModalOpen(false);
    onShowToast(`Invoice ${newInvoice.invoiceNumber} created successfully!`, 'success');
    setNewInvPatient('');
    setNewInvMr('');
    setNewInvNotes('');
  };

  const handleMarkInvoicePaid = (id: string) => {
    const updated = invoices.map((inv) => {
      if (inv.id === id) {
        return { ...inv, paidAmount: inv.amount, status: 'paid' as const };
      }
      return inv;
    });
    saveInvoices(updated);
    onShowToast('Invoice marked as paid in full!', 'success');
  };

  const handleDeleteInvoice = (invoice: ErpInvoice) => {
    const performDelete = () => {
      saveInvoices(invoices.filter((i) => i.id !== invoice.id));
      onShowToast(`Invoice ${invoice.invoiceNumber} removed`, 'info');
    };
    if (onRequestConfirm) {
      onRequestConfirm(
        'Delete Fee Invoice',
        `Remove invoice ${invoice.invoiceNumber} for "${invoice.patientName}"?`,
        performDelete
      );
    } else {
      setInvoiceToDelete(invoice);
    }
  };

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const newExp: ErpExpense = {
      id: `EXP-${generateUUID().slice(0, 8).toUpperCase()}`,
      voucherNumber: `VCH-2026-${Math.floor(100 + Math.random() * 900)}`,
      category: newExpCategory,
      title: newExpTitle.trim(),
      branch: newExpBranch,
      amount: Number(newExpAmount) || 0,
      date: new Date().toISOString().split('T')[0],
      paidTo: newExpPaidTo.trim(),
      approvedBy: `${currentUser.name} (${currentUser.title})`,
      paymentMethod: newExpMethod,
      receiptRef: newExpRef.trim() || undefined,
    };

    saveExpenses([newExp, ...expenses]);
    setIsExpenseModalOpen(false);
    onShowToast(`Expense voucher ${newExp.voucherNumber} recorded!`, 'success');
    setNewExpTitle('');
    setNewExpPaidTo('');
    setNewExpRef('');
  };

  const handleCreateInventoryItem = (e: React.FormEvent) => {
    e.preventDefault();
    const newItem: ErpInventoryItem = {
      id: `ITEM-${generateUUID().slice(0, 8).toUpperCase()}`,
      name: newInvName.trim(),
      category: newInvCategory,
      branch: newInvLocBranch,
      quantity: Number(newInvQty) || 0,
      unit: newInvUnit.trim() || 'Units',
      minThreshold: Number(newInvThreshold) || 1,
      unitCost: Number(newInvCost) || 0,
      condition: 'Optimal',
      lastRestocked: new Date().toISOString().split('T')[0],
    };

    saveInventory([newItem, ...inventory]);
    setIsInventoryModalOpen(false);
    onShowToast(`Equipment ${newItem.name} added to inventory!`, 'success');
    setNewInvName('');
  };

  const handleAdjustStock = (id: string, delta: number) => {
    const updated = inventory.map((item) => {
      if (item.id === id) {
        const newQty = Math.max(0, item.quantity + delta);
        const condition: ErpInventoryItem['condition'] =
          newQty <= item.minThreshold ? 'Low Stock' : 'Optimal';
        return { ...item, quantity: newQty, condition };
      }
      return item;
    });
    saveInventory(updated);
  };

  const handleDisbursePayroll = (id: string) => {
    const updated = payroll.map((pay) => {
      if (pay.id === id) {
        return {
          ...pay,
          status: 'Paid' as const,
          paymentDate: new Date().toISOString().split('T')[0],
        };
      }
      return pay;
    });
    savePayroll(updated);
    onShowToast('Salary status marked as Disbursed!', 'success');
  };

  const downloadCsvBlob = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportInvoicesCsv = () => {
    const headers = ['Invoice #', 'Date', 'Patient Name', 'General Reg. No (GRN)', 'Branch', 'Service', 'Therapist', 'Amount (PKR)', 'Paid (PKR)', 'Status', 'Payment Method', 'Notes'];
    const rows = filteredInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.date,
      `"${inv.patientName.replace(/"/g, '""')}"`,
      inv.grn || inv.mrNumber,
      inv.branch,
      `"${inv.service.replace(/"/g, '""')}"`,
      `"${inv.therapist.replace(/"/g, '""')}"`,
      inv.amount,
      inv.paidAmount,
      inv.status,
      inv.paymentMethod,
      `"${(inv.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadCsvBlob(csvContent, `therapy_hub_invoices_${new Date().toISOString().split('T')[0]}.csv`);
    onShowToast('Invoices exported to CSV successfully!', 'success');
  };

  const handleExportExpensesCsv = () => {
    const headers = ['Voucher #', 'Date', 'Title', 'Category', 'Branch', 'Amount (PKR)', 'Paid To', 'Approved By', 'Payment Method', 'Receipt Ref'];
    const rows = filteredExpenses.map((exp) => [
      exp.voucherNumber,
      exp.date,
      `"${exp.title.replace(/"/g, '""')}"`,
      `"${exp.category.replace(/"/g, '""')}"`,
      exp.branch,
      exp.amount,
      `"${exp.paidTo.replace(/"/g, '""')}"`,
      `"${exp.approvedBy.replace(/"/g, '""')}"`,
      exp.paymentMethod,
      exp.receiptRef || '',
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadCsvBlob(csvContent, `therapy_hub_expenses_${new Date().toISOString().split('T')[0]}.csv`);
    onShowToast('Expenses exported to CSV successfully!', 'success');
  };

  const handleExportInventoryCsv = () => {
    const headers = ['Item Name', 'Category', 'Branch', 'Quantity', 'Unit', 'Min Threshold', 'Unit Cost (PKR)', 'Condition', 'Last Restocked'];
    const rows = filteredInventory.map((item) => [
      `"${item.name.replace(/"/g, '""')}"`,
      `"${item.category.replace(/"/g, '""')}"`,
      item.branch,
      item.quantity,
      item.unit,
      item.minThreshold,
      item.unitCost,
      item.condition,
      item.lastRestocked,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadCsvBlob(csvContent, `therapy_hub_inventory_${new Date().toISOString().split('T')[0]}.csv`);
    onShowToast('Inventory exported to CSV successfully!', 'success');
  };

  const handleExportPayrollCsv = () => {
    const headers = ['Staff Name', 'Role', 'Branch', 'Month', 'Base Salary (PKR)', 'Session Bonus (PKR)', 'Deductions (PKR)', 'Net Salary (PKR)', 'Status', 'Payment Date'];
    const rows = filteredPayroll.map((pay) => [
      `"${pay.staffName.replace(/"/g, '""')}"`,
      `"${pay.role.replace(/"/g, '""')}"`,
      pay.branch,
      pay.month,
      pay.baseSalary,
      pay.sessionsBonus,
      pay.deductions,
      pay.netSalary,
      pay.status,
      pay.paymentDate || '',
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadCsvBlob(csvContent, `therapy_hub_payroll_${new Date().toISOString().split('T')[0]}.csv`);
    onShowToast('Payroll register exported to CSV successfully!', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Top ERP Header Banner */}
      <div
        className={`p-5 sm:p-6 rounded-3xl border shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
          isLight
            ? 'bg-gradient-to-r from-emerald-50 via-slate-50 to-amber-50 border-emerald-200 text-slate-900'
            : 'bg-gradient-to-r from-slate-900 via-slate-900/95 to-slate-950 border-slate-800 text-white'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div
            className={`p-3.5 rounded-2xl border shrink-0 ${
              isLight
                ? 'bg-amber-100 border-amber-300 text-amber-700'
                : 'bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border-amber-500/40 text-amber-300'
            }`}
          >
            <Wallet className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                Therapy Hub Mini ERP System
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border flex items-center gap-1 ${
                  isLight
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                }`}
              >
                <ShieldCheck className={`w-3 h-3 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
                ADMIN & HIGHER AUTHORITIES ONLY
              </span>
            </div>
            <p className={`text-xs sm:text-sm mt-1 font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Multi-branch patient fee billing, operational petty cash, clinical asset inventory & staff compensation ledger
            </p>
          </div>
        </div>

        {/* Branch Filter Switcher for ERP */}
        <div className={`flex items-center gap-1.5 p-1.5 rounded-2xl border shrink-0 ${
          isLight ? 'bg-slate-100/90 border-slate-200' : 'bg-black/30 border-slate-800/80'
        }`}>
          <button
            type="button"
            onClick={() => setBranchFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              branchFilter === 'all'
                ? 'bg-slate-700 text-white shadow-xs'
                : isLight
                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            All Campuses
          </button>
          <button
            type="button"
            onClick={() => setBranchFilter('johar')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
              branchFilter === 'johar'
                ? 'bg-emerald-600 text-white shadow-xs font-black'
                : isLight
                ? 'text-amber-800 hover:text-amber-950 hover:bg-amber-100/60'
                : 'text-amber-400/90 hover:text-amber-300'
            }`}
          >
            <Star className={`w-3 h-3 ${isLight ? 'text-amber-600 fill-amber-500' : 'text-amber-300 fill-amber-300'}`} />
            <span>Johar Main</span>
          </button>
          <button
            type="button"
            onClick={() => setBranchFilter('pechs')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
              branchFilter === 'pechs'
                ? 'bg-cyan-600 text-white shadow-xs font-black'
                : isLight
                ? 'text-cyan-800 hover:text-cyan-950 hover:bg-cyan-100/60'
                : 'text-cyan-400/90 hover:text-cyan-300'
            }`}
          >
            <Building2 className={`w-3 h-3 ${isLight ? 'text-cyan-600' : 'text-cyan-300'}`} />
            <span>PECHS</span>
          </button>
        </div>
      </div>

      {/* Financial KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Total Fees Collected */}
        <div className={`p-4 sm:p-5 rounded-2xl border shadow-lg ${
          isLight ? 'bg-white border-emerald-200 text-slate-900 shadow-sm' : 'bg-slate-900/90 border-emerald-500/30'
        }`}>
          <div className="flex items-center justify-between text-xs">
            <span className={`font-semibold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Fees Collected</span>
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-500">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className={`text-2xl font-black font-mono tabular-nums ${isLight ? 'text-emerald-700' : 'text-white'}`}>
              PKR {kpis.totalCollected.toLocaleString()}
            </span>
          </div>
          <div className={`mt-2 text-[11px] font-medium flex items-center gap-1 ${isLight ? 'text-emerald-800' : 'text-emerald-400'}`}>
            <span>Invoiced: PKR {kpis.totalInvoiced.toLocaleString()}</span>
          </div>
        </div>

        {/* 2. Clinic Expenses */}
        <div className={`p-4 sm:p-5 rounded-2xl border shadow-lg ${
          isLight ? 'bg-white border-rose-200 text-slate-900 shadow-sm' : 'bg-slate-900/90 border-rose-500/30'
        }`}>
          <div className="flex items-center justify-between text-xs">
            <span className={`font-semibold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Operational Expenses</span>
            <div className="p-2 rounded-xl bg-rose-500/20 text-rose-500">
              <ArrowDownRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className={`text-2xl font-black font-mono tabular-nums ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
              PKR {kpis.totalExpenses.toLocaleString()}
            </span>
          </div>
          <div className={`mt-2 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            Rent, Utilities, Maintenance & Refreshments
          </div>
        </div>

        {/* 3. Net Operating Margin */}
        <div className={`p-4 sm:p-5 rounded-2xl border shadow-lg ${
          isLight ? 'bg-white border-amber-200 text-slate-900 shadow-sm' : 'bg-slate-900/90 border-amber-500/30'
        }`}>
          <div className="flex items-center justify-between text-xs">
            <span className={`font-semibold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Net Operating Margin</span>
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-500">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span
              className={`text-2xl font-black font-mono tabular-nums ${
                kpis.netProfit >= 0 ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : (isLight ? 'text-rose-700' : 'text-rose-400')
              }`}
            >
              PKR {kpis.netProfit.toLocaleString()}
            </span>
          </div>
          <div className={`mt-2 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            Collected Cash flow minus Operational costs
          </div>
        </div>

        {/* 4. Pending Uncollected Dues */}
        <div className={`p-4 sm:p-5 rounded-2xl border shadow-lg ${
          isLight ? 'bg-white border-cyan-200 text-slate-900 shadow-sm' : 'bg-slate-900/90 border-cyan-500/30'
        }`}>
          <div className="flex items-center justify-between text-xs">
            <span className={`font-semibold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Unpaid Fee Dues</span>
            <div className={`p-2 rounded-xl bg-cyan-500/20 ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className={`text-2xl font-black font-mono tabular-nums ${isLight ? 'text-cyan-800' : 'text-cyan-300'}`}>
              PKR {kpis.pendingReceivables.toLocaleString()}
            </span>
          </div>
          <div className={`mt-2 text-[11px] font-medium ${isLight ? 'text-cyan-800' : 'text-cyan-400'}`}>
            Pending patient session dues
          </div>
        </div>
      </div>

      {/* Mini ERP Sub-Tabs Navigation */}
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} pb-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setErpSubTab('billing')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              erpSubTab === 'billing'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                : isLight
                ? 'bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200 border border-slate-300'
                : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Patient Billing & Invoicing</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/30">
              {filteredInvoices.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setErpSubTab('expenses')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              erpSubTab === 'expenses'
                ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-md'
                : isLight
                ? 'bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200 border border-slate-300'
                : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>Petty Cash & Expenses</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/30">
              {filteredExpenses.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setErpSubTab('inventory')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              erpSubTab === 'inventory'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                : isLight
                ? 'bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200 border border-slate-300'
                : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>Therapy Equipment Inventory</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/30">
              {filteredInventory.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setErpSubTab('payroll')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              erpSubTab === 'payroll'
                ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md'
                : isLight
                ? 'bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200 border border-slate-300'
                : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Staff Payroll & Compensation</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/30">
              {filteredPayroll.length}
            </span>
          </button>
        </div>

        {/* Action Button depending on sub-tab */}
        <div className="flex flex-wrap items-center gap-2">
          {erpSubTab === 'billing' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedReceiptToPrint(null);
                  setIsDualReceiptModalOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-amber-500 to-emerald-600 hover:from-amber-400 hover:to-emerald-500 text-slate-950 flex items-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer"
                title="Generate & Print 2-in-1 Dual Receipt (Office Copy & Client Copy on single A4 sheet)"
              >
                <Printer className="w-4 h-4 text-slate-950" />
                <span>+ Dual Receipt (2-in-1 Slip)</span>
              </button>
              <button
                type="button"
                onClick={() => setIsInvoiceModalOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-2 shadow-lg shadow-emerald-950/50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Create Fee Invoice</span>
              </button>
              <button
                type="button"
                onClick={handleExportInvoicesCsv}
                className={`px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer shadow-xs ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
                title="Export invoices to CSV"
              >
                <Download className="w-4 h-4 text-cyan-500" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>
            </>
          )}

          {erpSubTab === 'expenses' && (
            <>
              <button
                type="button"
                onClick={() => setIsExpenseModalOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-2 shadow-lg shadow-rose-950/50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Record Clinic Expense</span>
              </button>
              <button
                type="button"
                onClick={handleExportExpensesCsv}
                className={`px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer shadow-xs ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
                title="Export expenses to CSV"
              >
                <Download className="w-4 h-4 text-rose-500" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>
            </>
          )}

          {erpSubTab === 'inventory' && (
            <>
              <button
                type="button"
                onClick={() => setIsInventoryModalOpen(true)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white flex items-center gap-2 shadow-lg shadow-cyan-950/50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add Equipment Item</span>
              </button>
              <button
                type="button"
                onClick={handleExportInventoryCsv}
                className={`px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer shadow-xs ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
                title="Export inventory to CSV"
              >
                <Download className="w-4 h-4 text-cyan-500" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>
            </>
          )}

          {erpSubTab === 'payroll' && (
            <button
              type="button"
              onClick={handleExportPayrollCsv}
              className={`px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer shadow-xs ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Export payroll to CSV"
            >
              <Download className="w-4 h-4 text-amber-500" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Search Input Bar */}
      <div className="relative">
        <Search className={`w-4 h-4 absolute left-3.5 top-3.5 ${isLight ? 'text-slate-400' : 'text-slate-500'}`} />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={`Search ${erpSubTab} records by patient, staff, voucher, or category...`}
          className={`w-full border rounded-2xl pl-10 pr-4 py-2.5 text-xs focus:outline-none focus:border-cyan-500 ${
            isLight
              ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
              : 'bg-slate-900/90 border-slate-800 text-white placeholder:text-slate-500'
          }`}
        />
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: PATIENT BILLING & INVOICING */}
      {/* ========================================================================= */}
      {erpSubTab === 'billing' && (
        <div className={`rounded-3xl overflow-hidden border ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className={`w-full text-left text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <thead className={`text-[11px] font-bold uppercase tracking-wider ${tableHeaderClass}`}>
                <tr>
                  <th className="py-3.5 px-4">Invoice #</th>
                  <th className="py-3.5 px-4">Patient / GRN</th>
                  <th className="py-3.5 px-4">Campus Branch</th>
                  <th className="py-3.5 px-4">Service & Therapist</th>
                  <th className="py-3.5 px-4">Amount (PKR)</th>
                  <th className="py-3.5 px-4">Status & Mode</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/60'} font-medium`}>
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className={`py-8 text-center ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      No invoices found matching current criteria.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => (
                    <tr key={inv.id} className={`${isLight ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'} transition-colors`}>
                      <td className={`py-3 px-4 font-mono font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {inv.invoiceNumber}
                        <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{inv.date}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className={`font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>{inv.patientName}</div>
                        <div className={`text-[10px] font-mono ${isLight ? 'text-cyan-700 font-semibold' : 'text-cyan-400'}`}>{inv.grn || inv.mrNumber}</div>
                      </td>
                      <td className="py-3 px-4">
                        {inv.branch === 'johar' ? (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isLight
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}>
                            <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                            Johar Main
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isLight
                              ? 'bg-cyan-100 text-cyan-900 border border-cyan-300'
                              : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                          }`}>
                            <Building2 className="w-2.5 h-2.5" />
                            PECHS
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className={`font-semibold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{inv.service}</div>
                        <div className={`text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{inv.therapist}</div>
                      </td>
                      <td className={`py-3 px-4 font-mono font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        PKR {inv.amount.toLocaleString()}
                        {inv.paidAmount < inv.amount && (
                          <div className={`text-[10px] font-semibold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                            Due: PKR {(inv.amount - inv.paidAmount).toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              inv.status === 'paid'
                                ? isLight
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : inv.status === 'partial'
                                ? isLight
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : isLight
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            }`}
                          >
                            {inv.status}
                          </span>
                          <span className={`text-[10px] ${isLight ? 'text-slate-600 font-medium' : 'text-slate-400'}`}>{inv.paymentMethod}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {inv.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleMarkInvoicePaid(inv.id)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                isLight
                                  ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-emerald-300'
                                  : 'bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40'
                              }`}
                              title="Mark full payment received"
                            >
                              Mark Paid
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReceiptToPrint(inv);
                              setIsDualReceiptModalOpen(true);
                            }}
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              isLight
                                ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-slate-800 hover:bg-slate-700 text-amber-400 border-slate-700'
                            }`}
                            title="Generate & Print Official Dual Receipt (2-in-1 A4 Slip)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteInvoice(inv)}
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              isLight
                                ? 'bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-700 border-slate-300'
                                : 'bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 border-slate-700'
                            }`}
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: CLINIC EXPENSES & PETTY CASH */}
      {/* ========================================================================= */}
      {erpSubTab === 'expenses' && (
        <div className={`rounded-3xl overflow-hidden border ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className={`w-full text-left text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <thead className={`text-[11px] font-bold uppercase tracking-wider ${tableHeaderClass}`}>
                <tr>
                  <th className="py-3.5 px-4">Voucher #</th>
                  <th className="py-3.5 px-4">Expense Title & Category</th>
                  <th className="py-3.5 px-4">Campus</th>
                  <th className="py-3.5 px-4">Amount (PKR)</th>
                  <th className="py-3.5 px-4">Paid To</th>
                  <th className="py-3.5 px-4">Approved By</th>
                  <th className="py-3.5 px-4">Mode & Ref</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/60'} font-medium`}>
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className={`py-8 text-center ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      No expense records found.
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp) => (
                    <tr key={exp.id} className={`${isLight ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'} transition-colors`}>
                      <td className={`py-3 px-4 font-mono font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {exp.voucherNumber}
                        <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{exp.date}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className={`font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>{exp.title}</div>
                        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[9px] font-bold border ${
                          isLight
                            ? 'bg-slate-100 text-slate-700 border-slate-300'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}>
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {exp.branch === 'johar' ? (
                          <span className={`text-[10px] font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>★ Johar Main</span>
                        ) : (
                          <span className={`text-[10px] font-bold ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>PECHS Campus</span>
                        )}
                      </td>
                      <td className={`py-3 px-4 font-mono font-bold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                        PKR {exp.amount.toLocaleString()}
                      </td>
                      <td className={`py-3 px-4 ${isLight ? 'text-slate-800 font-medium' : 'text-slate-300'}`}>{exp.paidTo}</td>
                      <td className={`py-3 px-4 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{exp.approvedBy}</td>
                      <td className={`py-3 px-4 text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        <div>{exp.paymentMethod}</div>
                        {exp.receiptRef && (
                          <div className={`text-[10px] font-mono ${isLight ? 'text-cyan-700 font-semibold' : 'text-cyan-400'}`}>{exp.receiptRef}</div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: THERAPY EQUIPMENT INVENTORY */}
      {/* ========================================================================= */}
      {erpSubTab === 'inventory' && (
        <div className={`rounded-3xl overflow-hidden border ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className={`w-full text-left text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <thead className={`text-[11px] font-bold uppercase tracking-wider ${tableHeaderClass}`}>
                <tr>
                  <th className="py-3.5 px-4">Equipment Item</th>
                  <th className="py-3.5 px-4">Department Category</th>
                  <th className="py-3.5 px-4">Campus Location</th>
                  <th className="py-3.5 px-4">Stock Level</th>
                  <th className="py-3.5 px-4">Condition</th>
                  <th className="py-3.5 px-4">Unit Cost (PKR)</th>
                  <th className="py-3.5 px-4 text-right">Quick Stock Count</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/60'} font-medium`}>
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className={`py-8 text-center ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      No equipment records found.
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map((item) => (
                    <tr key={item.id} className={`${isLight ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'} transition-colors`}>
                      <td className={`py-3 px-4 font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>{item.name}</td>
                      <td className={`py-3 px-4 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{item.category}</td>
                      <td className="py-3 px-4">
                        {item.branch === 'johar' ? (
                          <span className={`text-[10px] font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>★ Johar Main</span>
                        ) : (
                          <span className={`text-[10px] font-bold ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>PECHS Campus</span>
                        )}
                      </td>
                      <td className={`py-3 px-4 font-mono font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {item.quantity} {item.unit}
                        <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          Min Alert: {item.minThreshold} {item.unit}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            item.condition === 'Optimal'
                              ? isLight
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : isLight
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {item.condition}
                        </span>
                      </td>
                      <td className={`py-3 px-4 font-mono ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                        PKR {item.unitCost.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAdjustStock(item.id, -1)}
                            className={`w-7 h-7 rounded-lg font-bold flex items-center justify-center cursor-pointer border ${
                              isLight
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                            }`}
                          >
                            -
                          </button>
                          <span className={`font-mono text-xs font-bold px-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAdjustStock(item.id, 1)}
                            className={`w-7 h-7 rounded-lg font-bold flex items-center justify-center cursor-pointer border ${
                              isLight
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                            }`}
                          >
                            +
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 4: STAFF PAYROLL & COMPENSATION */}
      {/* ========================================================================= */}
      {erpSubTab === 'payroll' && (
        <div className={`rounded-3xl overflow-hidden border ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className={`w-full text-left text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <thead className={`text-[11px] font-bold uppercase tracking-wider ${tableHeaderClass}`}>
                <tr>
                  <th className="py-3.5 px-4">Specialist / Staff</th>
                  <th className="py-3.5 px-4">Clinical Role</th>
                  <th className="py-3.5 px-4">Campus</th>
                  <th className="py-3.5 px-4">Base Salary</th>
                  <th className="py-3.5 px-4">Sessions Bonus</th>
                  <th className="py-3.5 px-4">Net Payable</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/60'} font-medium`}>
                {filteredPayroll.length === 0 ? (
                  <tr>
                    <td colSpan={8} className={`py-8 text-center ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      No payroll records found.
                    </td>
                  </tr>
                ) : (
                  filteredPayroll.map((pay) => (
                    <tr key={pay.id} className={`${isLight ? 'hover:bg-slate-100/70' : 'hover:bg-slate-800/40'} transition-colors`}>
                      <td className={`py-3 px-4 font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>{pay.staffName}</td>
                      <td className={`py-3 px-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{pay.role}</td>
                      <td className="py-3 px-4">
                        {pay.branch === 'johar' ? (
                          <span className={`text-[10px] font-bold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>★ Johar Main</span>
                        ) : (
                          <span className={`text-[10px] font-bold ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>PECHS Campus</span>
                        )}
                      </td>
                      <td className={`py-3 px-4 font-mono ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                        PKR {pay.baseSalary.toLocaleString()}
                      </td>
                      <td className={`py-3 px-4 font-mono ${isLight ? 'text-emerald-700 font-bold' : 'text-emerald-400'}`}>
                        +PKR {pay.sessionsBonus.toLocaleString()}
                      </td>
                      <td className={`py-3 px-4 font-mono font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        PKR {pay.netSalary.toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            pay.status === 'Paid'
                              ? isLight
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : pay.status === 'Processing'
                              ? isLight
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : isLight
                              ? 'bg-slate-200 text-slate-700 border border-slate-300'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {pay.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {pay.status !== 'Paid' ? (
                          <button
                            type="button"
                            onClick={() => handleDisbursePayroll(pay.id)}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                          >
                            Disburse
                          </button>
                        ) : (
                          <span className={`text-[11px] font-mono ${isLight ? 'text-emerald-700 font-semibold' : 'text-emerald-400'}`}>Disbursed</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE FEE INVOICE */}
      {/* ========================================================================= */}
      {isInvoiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className={modalBoxClass}>
            <button
              type="button"
              onClick={() => setIsInvoiceModalOpen(false)}
              className={modalCloseIcon}
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className={`flex items-center gap-2 ${modalTitleClass}`}>
              <Receipt className="w-5 h-5 text-emerald-500" />
              <span>Create Patient Fee Invoice</span>
            </h3>
            <p className={modalSubClass}>
              Issue an official therapy session receipt & financial invoice
            </p>

            <form onSubmit={handleCreateInvoice} className={`space-y-4 mt-6 text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <div>
                <label className={formLabelClass}>Patient Full Name *</label>
                <input
                  type="text"
                  required
                  value={newInvPatient}
                  onChange={(e) => setNewInvPatient(e.target.value)}
                  placeholder="e.g. Muhammad Ali"
                  className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border ${inputClass}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={formLabelClass}>General Reg. No (GRN)</label>
                  <input
                    type="text"
                    value={newInvMr}
                    onChange={(e) => setNewInvMr(e.target.value.toUpperCase())}
                    placeholder="e.g. GR-1007"
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border ${inputClass}`}
                  />
                </div>
                <div>
                  <label className={formLabelClass}>Campus Branch *</label>
                  <select
                    value={newInvBranch}
                    onChange={(e) => setNewInvBranch(e.target.value as 'johar' | 'pechs')}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border ${inputClass}`}
                  >
                    <option value="johar">Johar Branch (Main Branch)</option>
                    <option value="pechs">PECHS Branch Campus</option>
                  </select>
                </div>
              </div>

              <div>
                <label className={formLabelClass}>Therapeutic Service *</label>
                <select
                  value={newInvService}
                  onChange={(e) => setNewInvService(e.target.value)}
                  className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border ${inputClass}`}
                >
                  <option value="Occupational Therapy (OT)">Occupational Therapy (OT)</option>
                  <option value="Speech & Language Therapy (SLT)">Speech & Language Therapy (SLT)</option>
                  <option value="Pediatric Physiotherapy">Pediatric Physiotherapy</option>
                  <option value="Clinical Baseline Assessment">Clinical Baseline Assessment</option>
                  <option value="Sensory Gym Package">Sensory Gym Package (Monthly)</option>
                  <option value="Behavioral & ABA Therapy">Behavioral & ABA Therapy</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={formLabelClass}>Total Fee (PKR) *</label>
                  <input
                    type="number"
                    required
                    value={newInvAmount}
                    onChange={(e) => setNewInvAmount(e.target.value)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border font-mono ${inputClass}`}
                  />
                </div>
                <div>
                  <label className={formLabelClass}>Amount Paid (PKR) *</label>
                  <input
                    type="number"
                    required
                    value={newInvPaid}
                    onChange={(e) => setNewInvPaid(e.target.value)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border font-mono ${inputClass}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={formLabelClass}>Payment Method</label>
                  <select
                    value={newInvMethod}
                    onChange={(e) => setNewInvMethod(e.target.value as any)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border ${inputClass}`}
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer (Online)</option>
                    <option value="EasyPaisa">EasyPaisa</option>
                    <option value="JazzCash">JazzCash</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <div>
                  <label className={formLabelClass}>Treating Specialist</label>
                  <input
                    type="text"
                    value={newInvTherapist}
                    onChange={(e) => setNewInvTherapist(e.target.value)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border ${inputClass}`}
                  />
                </div>
              </div>

              <div>
                <label className={formLabelClass}>Notes / Remarks</label>
                <input
                  type="text"
                  value={newInvNotes}
                  onChange={(e) => setNewInvNotes(e.target.value)}
                  placeholder="e.g. 8 sessions advance"
                  className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-emerald-500 border ${inputClass}`}
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsInvoiceModalOpen(false)}
                  className={modalCancelBtn}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow-md shadow-emerald-900/30"
                >
                  Save & Issue Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: RECORD EXPENSE */}
      {/* ========================================================================= */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className={modalBoxClass}>
            <button
              type="button"
              onClick={() => setIsExpenseModalOpen(false)}
              className={modalCloseIcon}
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className={`flex items-center gap-2 ${modalTitleClass}`}>
              <DollarSign className="w-5 h-5 text-rose-500" />
              <span>Record Clinic Operational Expense</span>
            </h3>
            <p className={modalSubClass}>
              Log clinic administrative and running expenditures
            </p>

            <form onSubmit={handleCreateExpense} className={`space-y-4 mt-6 text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <div>
                <label className={formLabelClass}>Expense Description *</label>
                <input
                  type="text"
                  required
                  value={newExpTitle}
                  onChange={(e) => setNewExpTitle(e.target.value)}
                  placeholder="e.g. Generator Fuel & Routine Servicing"
                  className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-rose-500 border ${inputClass}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={formLabelClass}>Category *</label>
                  <select
                    value={newExpCategory}
                    onChange={(e) => setNewExpCategory(e.target.value as any)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-rose-500 border ${inputClass}`}
                  >
                    <option value="Utilities & Bills">Utilities & Power Bills</option>
                    <option value="Sensory Gym & Equipment">Sensory Gym & Equipment</option>
                    <option value="Rent & Premises">Rent & Premises</option>
                    <option value="Staff Refreshments">Staff Refreshments & Tea</option>
                    <option value="Cleaning & Hygiene">Cleaning & Sanitization</option>
                    <option value="Clinical Assessment Tools">Assessment Tools & Stationery</option>
                    <option value="Miscellaneous">Miscellaneous</option>
                  </select>
                </div>
                <div>
                  <label className={formLabelClass}>Campus Branch *</label>
                  <select
                    value={newExpBranch}
                    onChange={(e) => setNewExpBranch(e.target.value as 'johar' | 'pechs')}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-rose-500 border ${inputClass}`}
                  >
                    <option value="johar">Johar Branch (Main Branch)</option>
                    <option value="pechs">PECHS Branch Campus</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={formLabelClass}>Amount (PKR) *</label>
                  <input
                    type="number"
                    required
                    value={newExpAmount}
                    onChange={(e) => setNewExpAmount(e.target.value)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-rose-500 border font-mono ${inputClass}`}
                  />
                </div>
                <div>
                  <label className={formLabelClass}>Paid To (Vendor/Person) *</label>
                  <input
                    type="text"
                    required
                    value={newExpPaidTo}
                    onChange={(e) => setNewExpPaidTo(e.target.value)}
                    placeholder="e.g. PSO Petrol Pump"
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-rose-500 border ${inputClass}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={formLabelClass}>Payment Mode</label>
                  <select
                    value={newExpMethod}
                    onChange={(e) => setNewExpMethod(e.target.value as any)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-rose-500 border ${inputClass}`}
                  >
                    <option value="Cash">Cash (Petty Cash)</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className={formLabelClass}>Receipt / Bill Voucher Ref</label>
                  <input
                    type="text"
                    value={newExpRef}
                    onChange={(e) => setNewExpRef(e.target.value)}
                    placeholder="e.g. INV-9042"
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-rose-500 border ${inputClass}`}
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsExpenseModalOpen(false)}
                  className={modalCancelBtn}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer shadow-md shadow-rose-900/30"
                >
                  Record Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ADD INVENTORY ITEM */}
      {/* ========================================================================= */}
      {isInventoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className={modalBoxClass}>
            <button
              type="button"
              onClick={() => setIsInventoryModalOpen(false)}
              className={modalCloseIcon}
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className={`flex items-center gap-2 ${modalTitleClass}`}>
              <Boxes className="w-5 h-5 text-cyan-500" />
              <span>Add Equipment to Inventory</span>
            </h3>
            <p className={modalSubClass}>
              Register diagnostic kits, sensory gym equipment, or clinical assets
            </p>

            <form onSubmit={handleCreateInventoryItem} className={`space-y-4 mt-6 text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <div>
                <label className={formLabelClass}>Equipment / Item Name *</label>
                <input
                  type="text"
                  required
                  value={newInvName}
                  onChange={(e) => setNewInvName(e.target.value)}
                  placeholder="e.g. Fine Motor Pegboard Set"
                  className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-cyan-500 border ${inputClass}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={formLabelClass}>Category *</label>
                  <select
                    value={newInvCategory}
                    onChange={(e) => setNewInvCategory(e.target.value as any)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-cyan-500 border ${inputClass}`}
                  >
                    <option value="Sensory Integration">Sensory Integration</option>
                    <option value="Speech & Language">Speech & Language</option>
                    <option value="Physical Therapy">Physical Therapy</option>
                    <option value="Clinical Stationery">Clinical Stationery</option>
                    <option value="Electronics & IT">Electronics & IT</option>
                  </select>
                </div>
                <div>
                  <label className={formLabelClass}>Campus Location *</label>
                  <select
                    value={newInvLocBranch}
                    onChange={(e) => setNewInvLocBranch(e.target.value as 'johar' | 'pechs')}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-cyan-500 border ${inputClass}`}
                  >
                    <option value="johar">Johar Branch (Main Branch)</option>
                    <option value="pechs">PECHS Branch Campus</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={formLabelClass}>Quantity *</label>
                  <input
                    type="number"
                    required
                    value={newInvQty}
                    onChange={(e) => setNewInvQty(e.target.value)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-cyan-500 border font-mono ${inputClass}`}
                  />
                </div>
                <div>
                  <label className={formLabelClass}>Unit</label>
                  <input
                    type="text"
                    value={newInvUnit}
                    onChange={(e) => setNewInvUnit(e.target.value)}
                    placeholder="Units / Sets"
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-cyan-500 border ${inputClass}`}
                  />
                </div>
                <div>
                  <label className={formLabelClass}>Min Threshold</label>
                  <input
                    type="number"
                    value={newInvThreshold}
                    onChange={(e) => setNewInvThreshold(e.target.value)}
                    className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-cyan-500 border font-mono ${inputClass}`}
                  />
                </div>
              </div>

              <div>
                <label className={formLabelClass}>Unit Cost / Value (PKR)</label>
                <input
                  type="number"
                  value={newInvCost}
                  onChange={(e) => setNewInvCost(e.target.value)}
                  className={`w-full rounded-xl p-2.5 text-xs focus:outline-none focus:border-cyan-500 border font-mono ${inputClass}`}
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsInventoryModalOpen(false)}
                  className={modalCancelBtn}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer shadow-md shadow-cyan-900/30"
                >
                  Add Equipment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: OFFICIAL DUAL RECEIPT (2-IN-1 A4 SHEET - OFFICE & CLIENT COPY) */}
      {/* ========================================================================= */}
      <DualReceiptModal
        isOpen={isDualReceiptModalOpen || selectedReceiptToPrint !== null}
        onClose={() => {
          setIsDualReceiptModalOpen(false);
          setSelectedReceiptToPrint(null);
        }}
        invoiceToPreload={selectedReceiptToPrint}
        activeBranch={activeBranch}
        onSaveInvoice={(newInv) => {
          setInvoices((prev) => {
            const next = [newInv, ...prev];
            try {
              localStorage.setItem('th_erp_invoices_v1', JSON.stringify(next));
            } catch (e) {
              console.error(e);
            }
            return next;
          });
        }}
        onShowToast={onShowToast}
        theme={theme}
      />

      {invoiceToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className={modalBoxClass}>
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-rose-500/20 text-rose-400 border-rose-500/30'}`}>
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className={modalTitleClass}>Delete Fee Invoice</h3>
                <p className={modalSubClass}>
                  Remove {invoiceToDelete.invoiceNumber} for {invoiceToDelete.patientName}?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setInvoiceToDelete(null)}
                className={modalCancelBtn}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  saveInvoices(invoices.filter((i) => i.id !== invoiceToDelete.id));
                  onShowToast(`Invoice ${invoiceToDelete.invoiceNumber} removed`, 'info');
                  setInvoiceToDelete(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Delete Invoice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
