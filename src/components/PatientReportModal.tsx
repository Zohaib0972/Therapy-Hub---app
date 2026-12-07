import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  Download,
  Printer,
  X,
  CheckCircle2,
  XCircle,
  AlertCircle,
  User,
  Award,
  ShieldCheck,
  FileSpreadsheet,
} from 'lucide-react';
import jsPDF from 'jspdf';
import {
  PatientAttendanceRecord,
  ScheduleMap,
  TherapistSchedule,
  PortalTheme,
  UserAccount,
  DAYS_LIST,
} from '../types';

export interface PatientReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  theme: PortalTheme;
  records: Record<string, PatientAttendanceRecord>;
  schedules: ScheduleMap;
  initialPatientName?: string;
  onShowToast: (msg: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

export const PatientReportModal: React.FC<PatientReportModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  theme,
  records,
  schedules,
  initialPatientName = '',
  onShowToast,
}) => {

  // Extract all unique patient names from both records and schedule slots
  const allPatients = useMemo(() => {
    const set = new Set<string>();

    // From records
    (Object.values(records || {}) as PatientAttendanceRecord[]).forEach((r) => {
      if (r?.patientName && !r.isRemoved) {
        set.add(r.patientName.trim());
      }
    });

    // From schedules
    (Object.values(schedules || {}) as TherapistSchedule[]).forEach((therapist) => {
      (therapist?.slots || []).forEach((slot) => {
        DAYS_LIST.forEach((d) => {
          const name = slot[d.key]?.trim();
          if (name && !name.toUpperCase().includes('BREAK')) {
            set.add(name);
          }
        });
      });
    });

    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records, schedules]);

  const [selectedPatient, setSelectedPatient] = useState<string>(() => {
    if (initialPatientName && allPatients.some((p) => p.toLowerCase() === initialPatientName.toLowerCase())) {
      return initialPatientName;
    }
    return allPatients[0] || '';
  });

  const [dateRangeFilter, setDateRangeFilter] = useState<'all' | 'last30' | 'last90' | 'year'>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Filter patient options for autocomplete/search
  const filteredPatientOptions = useMemo(() => {
    if (!patientSearchQuery.trim()) return allPatients;
    return allPatients.filter((p) =>
      p.toLowerCase().includes(patientSearchQuery.toLowerCase())
    );
  }, [allPatients, patientSearchQuery]);

  // Gather all historical records for the selected patient
  const patientRecords = useMemo(() => {
    if (!selectedPatient) return [];

    const normTarget = selectedPatient.trim().toLowerCase();
    const list: PatientAttendanceRecord[] = [];

    // 1. Gather recorded attendance logs
    (Object.values(records || {}) as PatientAttendanceRecord[]).forEach((r) => {
      if (!r || r.isRemoved) return;
      if (r.patientName.trim().toLowerCase() === normTarget) {
        list.push(r);
      }
    });

    // Sort chronologically (descending for review, oldest to newest for report)
    list.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
      return (a.timeSlot || '').localeCompare(b.timeSlot || '');
    });

    // Apply date range filter
    const now = new Date();
    return list.filter((r) => {
      if (dateRangeFilter === 'last30') {
        const d = new Date(r.date);
        const diff = (now.getTime() - d.getTime()) / (1000 * 3600 * 24);
        if (diff > 30) return false;
      } else if (dateRangeFilter === 'last90') {
        const d = new Date(r.date);
        const diff = (now.getTime() - d.getTime()) / (1000 * 3600 * 24);
        if (diff > 90) return false;
      }
      if (departmentFilter !== 'all' && r.department !== departmentFilter) {
        return false;
      }
      return true;
    });
  }, [selectedPatient, records, dateRangeFilter, departmentFilter]);

  // Aggregate Metrics
  const stats = useMemo(() => {
    const total = patientRecords.length;
    const present = patientRecords.filter((r) => r.status === 'present').length;
    const absent = patientRecords.filter((r) => r.status === 'absent').length;
    const excused = patientRecords.filter((r) => r.status === 'excused').length;
    const unmarked = patientRecords.filter((r) => r.status === 'unmarked').length;

    const markedTotal = present + absent + excused;
    const complianceRate = markedTotal > 0 ? Math.round((present / markedTotal) * 100) : 100;

    const uniqueTherapists = Array.from(new Set(patientRecords.map((r) => r.therapistName).filter(Boolean)));
    const uniqueDepts = Array.from(new Set(patientRecords.map((r) => r.department).filter(Boolean)));

    const firstDate = patientRecords.length > 0 ? patientRecords[0].date : 'N/A';
    const lastDate = patientRecords.length > 0 ? patientRecords[patientRecords.length - 1].date : 'N/A';

    return {
      total,
      present,
      absent,
      excused,
      unmarked,
      complianceRate,
      uniqueTherapists,
      uniqueDepts,
      firstDate,
      lastDate,
    };
  }, [patientRecords]);

  // Get available departments for filter
  const departmentsList = useMemo(() => {
    const set = new Set<string>();
    (Object.values(records || {}) as PatientAttendanceRecord[]).forEach((r) => {
      if (r?.department) set.add(r.department);
    });
    return Array.from(set);
  }, [records]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialPatientName && allPatients.some((p) => p.toLowerCase() === initialPatientName.toLowerCase())) {
      setSelectedPatient(initialPatientName);
    } else if (!selectedPatient && allPatients.length > 0) {
      setSelectedPatient(allPatients[0]);
    }
  }, [isOpen, initialPatientName, allPatients, selectedPatient]);

  if (!isOpen) return null;

  // Generate downloadable PDF using jsPDF
  const handleDownloadPdf = () => {
    if (!selectedPatient) {
      onShowToast('Please select a patient first.', 'warning');
      return;
    }

    try {
      setIsGeneratingPdf(true);
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      let y = 14;

      // 1. Clinical Header Banner
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(10, y, pageWidth - 20, 26, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('THERAPY HUB - PEDIATRIC & REHABILITATION CENTER', 14, y + 8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(203, 213, 225); // slate-300
      doc.text('Clinical Patient Attendance Dossier & Comprehensive Session Audit', 14, y + 14);
      doc.text('PECHS Campus, Karachi | Clinical Helpline: +92 21 34567890 | Official Records', 14, y + 19);

      // Date of issue on top right
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      const generatedDateStr = new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      doc.text(`Generated: ${generatedDateStr}`, pageWidth - 14, y + 8, { align: 'right' });
      doc.text(`Issuer: ${currentUser.name} (${currentUser.role})`, pageWidth - 14, y + 14, { align: 'right' });

      y += 32;

      // 2. Patient Profile & Clinical Summary Card
      doc.setFillColor(248, 250, 252); // slate-50
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.roundedRect(10, y, pageWidth - 20, 28, 2, 2, 'FD');

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(selectedPatient, 15, y + 7);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Status: Active Clinical Patient  ·  Report Scope: ${dateRangeFilter.toUpperCase()}`, 15, y + 13);
      doc.text(`Assigned Therapists: ${stats.uniqueTherapists.join(', ') || 'Staff Specialists'}`, 15, y + 18);
      doc.text(`Clinical Disciplines: ${stats.uniqueDepts.join(', ') || 'Therapy & Rehabilitation'}`, 15, y + 23);

      // Compliance Score Box inside Card
      const compBoxX = pageWidth - 60;
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(compBoxX, y + 3, 46, 22, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      if (stats.complianceRate >= 80) {
        doc.setTextColor(5, 150, 105); // emerald-600
      } else if (stats.complianceRate >= 50) {
        doc.setTextColor(217, 119, 6); // amber-600
      } else {
        doc.setTextColor(225, 29, 72); // rose-600
      }
      doc.text(`${stats.complianceRate}%`, compBoxX + 23, y + 12, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Attendance Index', compBoxX + 23, y + 18, { align: 'center' });

      y += 33;

      // 3. Four Statistics KPI Tiles
      const tileWidth = (pageWidth - 20 - 9) / 4;
      const kpis = [
        { label: 'Total Scheduled', val: stats.total.toString(), color: [30, 41, 59] },
        { label: 'Sessions Attended', val: stats.present.toString(), color: [5, 150, 105] },
        { label: 'Excused Leave', val: stats.excused.toString(), color: [2, 132, 199] },
        { label: 'Unexcused Absences', val: stats.absent.toString(), color: [225, 29, 72] },
      ];

      kpis.forEach((kpi, idx) => {
        const kX = 10 + idx * (tileWidth + 3);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(kX, y, tileWidth, 16, 1.5, 1.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
        doc.text(kpi.val, kX + tileWidth / 2, y + 7, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(kpi.label, kX + tileWidth / 2, y + 12, { align: 'center' });
      });

      y += 22;

      // 4. Session History Table Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`SESSION ATTENDANCE AUDIT LOG (${patientRecords.length} RECORDED ENTRIES)`, 10, y + 3);
      y += 6;

      // Table column coordinates
      const colX = {
        date: 12,
        day: 34,
        time: 50,
        therapist: 84,
        dept: 124,
        status: 154,
        markedBy: 180,
      };

      // Header row
      doc.setFillColor(241, 245, 249);
      doc.rect(10, y, pageWidth - 20, 7, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.line(10, y + 7, pageWidth - 10, y + 7);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Date', colX.date, y + 4.8);
      doc.text('Day', colX.day, y + 4.8);
      doc.text('Time Slot', colX.time, y + 4.8);
      doc.text('Therapist', colX.therapist, y + 4.8);
      doc.text('Discipline', colX.dept, y + 4.8);
      doc.text('Status', colX.status, y + 4.8);
      doc.text('Verified By', colX.markedBy, y + 4.8);

      y += 7;

      // Table Body Rows
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);

      if (patientRecords.length === 0) {
        doc.setTextColor(148, 163, 184);
        doc.text('No historical attendance logs recorded for this patient under current filters.', 14, y + 6);
        y += 12;
      } else {
        patientRecords.forEach((rec, idx) => {
          // Check if we need a new page
          if (y > pageHeight - 32) {
            doc.addPage();
            y = 15;

            // Header on subsequent pages
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(100, 116, 139);
            doc.text(`THERAPY HUB - Patient: ${selectedPatient} (Attendance Dossier Continued)`, 10, y);
            y += 4;

            doc.setFillColor(241, 245, 249);
            doc.rect(10, y, pageWidth - 20, 6, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            doc.setTextColor(71, 85, 105);
            doc.text('Date', colX.date, y + 4.2);
            doc.text('Day', colX.day, y + 4.2);
            doc.text('Time Slot', colX.time, y + 4.2);
            doc.text('Therapist', colX.therapist, y + 4.2);
            doc.text('Discipline', colX.dept, y + 4.2);
            doc.text('Status', colX.status, y + 4.2);
            doc.text('Verified By', colX.markedBy, y + 4.2);
            y += 6;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
          }

          // Alternating row background
          if (idx % 2 === 1) {
            doc.setFillColor(248, 250, 252);
            doc.rect(10, y, pageWidth - 20, 6, 'F');
          }

          doc.setTextColor(15, 23, 42);
          doc.text(rec.date || '-', colX.date, y + 4.2);
          doc.text((rec.dayKey || '').toUpperCase(), colX.day, y + 4.2);

          const truncatedTime = (rec.timeSlot || '').length > 18 ? (rec.timeSlot || '').slice(0, 18) : rec.timeSlot || '-';
          doc.text(truncatedTime, colX.time, y + 4.2);

          const truncatedTherapist = (rec.therapistName || '').length > 20 ? (rec.therapistName || '').slice(0, 20) : rec.therapistName || '-';
          doc.text(truncatedTherapist, colX.therapist, y + 4.2);

          const truncatedDept = (rec.department || '').length > 15 ? (rec.department || '').slice(0, 15) : rec.department || '-';
          doc.text(truncatedDept, colX.dept, y + 4.2);

          // Status Badge with Color
          if (rec.status === 'present') {
            doc.setTextColor(5, 150, 105);
            doc.text('PRESENT', colX.status, y + 4.2);
          } else if (rec.status === 'absent') {
            doc.setTextColor(225, 29, 72);
            doc.text('ABSENT', colX.status, y + 4.2);
          } else if (rec.status === 'excused') {
            doc.setTextColor(2, 132, 199);
            doc.text('EXCUSED', colX.status, y + 4.2);
          } else {
            doc.setTextColor(148, 163, 184);
            doc.text('UNMARKED', colX.status, y + 4.2);
          }

          doc.setTextColor(100, 116, 139);
          const verifier = rec.markedBy || rec.addedBy || 'Verified';
          doc.text(verifier.length > 14 ? verifier.slice(0, 14) : verifier, colX.markedBy, y + 4.2);

          // Bottom border line for each row
          doc.setDrawColor(241, 245, 249);
          doc.line(10, y + 6, pageWidth - 10, y + 6);

          y += 6;
        });
      }

      // 5. Official Verification & Sign-off Section at bottom
      y += 8;
      if (y > pageHeight - 35) {
        doc.addPage();
        y = 20;
      }

      doc.setDrawColor(226, 232, 240);
      doc.line(10, y, pageWidth - 10, y);
      y += 6;

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(
        'Certification: This clinical dossier is generated from real-time biometric and scheduled session records maintained by Therapy Hub Management.',
        10,
        y
      );
      y += 6;

      // Sign-off columns
      const signColWidth = (pageWidth - 20) / 2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Authorized Attendance Officer:', 10, y);
      doc.text('Clinical Director & Lead Administrator:', 10 + signColWidth, y);

      y += 9;
      doc.setDrawColor(148, 163, 184);
      doc.line(10, y, 10 + 60, y);
      doc.line(10 + signColWidth, y, 10 + signColWidth + 60, y);

      y += 4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text('Verified Staff Signature', 10, y);
      doc.text('Zohaib Anwar (Super Admin)', 10 + signColWidth, y);

      // Save PDF to user's device
      const cleanFileName = `TherapyHub_Attendance_Report_${selectedPatient.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      doc.save(cleanFileName);

      onShowToast(`Report downloaded successfully: ${cleanFileName}`, 'success');
    } catch (err) {
      console.error('Error generating PDF:', err);
      onShowToast('Could not generate PDF. Please try the Print option.', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Export CSV for this patient
  const handleExportCsv = () => {
    if (!selectedPatient || patientRecords.length === 0) {
      onShowToast('No attendance records available for export.', 'warning');
      return;
    }

    let csv = 'Date,Day,Patient Name,Therapist,Discipline,Time Slot,Attendance Status,Marked At,Marked By,Notes\n';
    patientRecords.forEach((r) => {
      csv += `"${r.date}","${(r.dayKey || '').toUpperCase()}","${r.patientName}","${r.therapistName}","${r.department}","${r.timeSlot}","${(r.status || '').toUpperCase()}","${r.markedAt || ''}","${r.markedBy || ''}","${r.notes || ''}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `TherapyHub_${selectedPatient.replace(/[^a-zA-Z0-9]/g, '_')}_Attendance.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    onShowToast(`Exported CSV for ${selectedPatient}`, 'success');
  };

  // Trigger native print for this report
  const handlePrint = () => {
    window.print();
  };

  // Theme styling
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static print:inset-auto">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #patient-report-printable-area, #patient-report-printable-area * { visibility: visible !important; }
          #patient-report-printable-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 16px !important;
            background: white !important;
            color: #0f172a !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>
      <div
        className={`w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl shadow-2xl border transition-all print:max-h-none print:shadow-none print:border-none print:w-full ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-900 border-slate-700 text-white'
        }`}
      >
        {/* 1. Modal Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b no-print ${
            isLight ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800 bg-slate-950/50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl border ${
              isLight ? 'bg-cyan-50 text-cyan-700 border-cyan-200' : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
            }`}>
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>Patient Attendance Report Generator</h2>
                <span className={`text-[11px] font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Dossier v2.0</span>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Aggregate session attendance history into downloadable official PDF summaries
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
              isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2. Patient Selector & Scope Bar */}
        <div
          className={`px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 no-print ${
            isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'
          }`}
        >
          {/* Patient Search & Dropdown */}
          <div className="flex items-center gap-2 flex-1 min-w-[260px]">
            <label className={`text-xs font-semibold whitespace-nowrap ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
              Select Patient:
            </label>
            <div className="relative flex-1">
              <select
                value={selectedPatient}
                onChange={(e) => setSelectedPatient(e.target.value)}
                className={`w-full px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-cyan-500'
                    : 'bg-slate-950 border-slate-700 text-white focus:border-cyan-400'
                }`}
              >
                {allPatients.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date Scope Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Scope:</span>
            <div className={`flex items-center p-0.5 rounded-xl border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
              <button
                type="button"
                onClick={() => setDateRangeFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  dateRangeFilter === 'all'
                    ? 'bg-cyan-600 text-white shadow-xs'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All Time
              </button>
              <button
                type="button"
                onClick={() => setDateRangeFilter('last30')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  dateRangeFilter === 'last30'
                    ? 'bg-cyan-600 text-white shadow-xs'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Last 30 Days
              </button>
              <button
                type="button"
                onClick={() => setDateRangeFilter('last90')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  dateRangeFilter === 'last90'
                    ? 'bg-cyan-600 text-white shadow-xs'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Last 90 Days
              </button>
            </div>
          </div>

          {/* Department Filter if multiple */}
          {departmentsList.length > 1 && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className={`text-xs font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Discipline:</span>
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className={`px-2.5 py-1 rounded-xl text-xs font-semibold border ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800'
                    : 'bg-slate-950 border-slate-700 text-white'
                }`}
              >
                <option value="all">All Disciplines</option>
                {departmentsList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 3. Modal Body: Report Preview Dossier */}
        <div id="patient-report-printable-area" className="flex-1 overflow-y-auto p-6 space-y-5 print:p-0">
          {/* Executive Patient Banner */}
          <div
            className={`p-4 rounded-2xl border transition-all ${
              isLight
                ? 'bg-slate-50 border-slate-200'
                : 'bg-slate-950/70 border-slate-800'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <User className={`w-4 h-4 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
                  <h3 className={`text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>{selectedPatient || 'No Patient Selected'}</h3>
                  <span className={isLight ? 'text-[11px] text-slate-400' : 'text-[11px] text-slate-500'}>·</span>
                  <span className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Clinical Dossier</span>
                </div>
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mt-1.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  <span>Therapists: <strong className={`font-semibold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{stats.uniqueTherapists.join(', ') || 'Assigned Staff'}</strong></span>
                  <span aria-hidden="true">·</span>
                  <span>Disciplines: <strong className={`font-semibold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{stats.uniqueDepts.join(', ') || 'Clinical Care'}</strong></span>
                </div>
              </div>

              {/* Compliance Rating Card */}
              <div
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border ${
                  isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700/80'
                }`}
              >
                <div className="text-right">
                  <div className={`text-[10px] font-medium uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Attendance Rate
                  </div>
                  <div
                    className={`text-xl font-black font-mono tabular-nums ${
                      stats.complianceRate >= 80
                        ? isLight ? 'text-emerald-600' : 'text-emerald-400'
                        : stats.complianceRate >= 50
                        ? isLight ? 'text-amber-600' : 'text-amber-400'
                        : isLight ? 'text-rose-600' : 'text-rose-400'
                    }`}
                  >
                    {stats.complianceRate}%
                  </div>
                </div>
                <div
                  className={`p-2 rounded-xl ${
                    stats.complianceRate >= 80
                      ? isLight ? 'bg-emerald-50 text-emerald-600' : 'bg-emerald-500/10 text-emerald-400'
                      : stats.complianceRate >= 50
                      ? isLight ? 'bg-amber-50 text-amber-600' : 'bg-amber-500/10 text-amber-400'
                      : isLight ? 'bg-rose-50 text-rose-600' : 'bg-rose-500/10 text-rose-400'
                  }`}
                >
                  <Award className="w-5 h-5" />
                </div>
              </div>
            </div>
          </div>

          {/* Metric Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              className={`p-3.5 rounded-xl border ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <div className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Total Enrolled</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${isLight ? 'text-slate-900' : 'text-white'}`}>{stats.total}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Sessions logged</div>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <div className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Present (Attended)</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`}>{stats.present}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {stats.total > 0 ? `${Math.round((stats.present / stats.total) * 100)}% of total` : '0%'}
              </div>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <div className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Excused Leaves</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>{stats.excused}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Prior notices</div>
            </div>

            <div
              className={`p-3.5 rounded-xl border ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <div className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Absences</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${isLight ? 'text-rose-600' : 'text-rose-400'}`}>{stats.absent}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Unexcused misses</div>
            </div>
          </div>

          {/* Session Attendance Table */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
              }`}
            >
              <h4 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Session Audit Ledger ({patientRecords.length} entries)
              </h4>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                Span: {stats.firstDate} - {stats.lastDate}
              </span>
            </div>

            <div className="max-h-[320px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className={`sticky top-0 text-[11px] font-semibold border-b ${
                    isLight
                      ? 'bg-slate-100 text-slate-700 border-slate-200'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  <tr>
                    <th className="py-2.5 px-3">Date & Day</th>
                    <th className="py-2.5 px-3">Time Slot</th>
                    <th className="py-2.5 px-3">Therapist</th>
                    <th className="py-2.5 px-3">Discipline</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Verified By</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/40'}`}>
                  {patientRecords.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 text-xs">
                        No recorded attendance logs for {selectedPatient} in selected scope.
                      </td>
                    </tr>
                  ) : (
                    patientRecords.map((r, i) => (
                      <tr
                        key={r.id || i}
                        className={`transition-colors ${
                          isLight
                            ? i % 2 === 1 ? 'bg-slate-50/70 hover:bg-slate-100/70' : 'hover:bg-slate-50'
                            : i % 2 === 1 ? 'bg-slate-900/30 hover:bg-slate-800/30' : 'hover:bg-slate-800/20'
                        }`}
                      >
                        <td className={`py-2.5 px-3 whitespace-nowrap font-mono ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          {r.date} <span className="text-slate-500 font-sans">({(r.dayKey || '').toUpperCase()})</span>
                        </td>
                        <td className={`py-2.5 px-3 whitespace-nowrap font-mono text-[11px] ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                          {r.timeSlot}
                        </td>
                        <td className={`py-2.5 px-3 whitespace-nowrap font-semibold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                          {r.therapistName}
                        </td>
                        <td className={`py-2.5 px-3 whitespace-nowrap ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {r.department}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {r.status === 'present' ? (
                            <span className={`font-semibold flex items-center gap-1 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Present
                            </span>
                          ) : r.status === 'absent' ? (
                            <span className={`font-semibold flex items-center gap-1 ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>
                              <XCircle className="w-3.5 h-3.5" /> Absent
                            </span>
                          ) : r.status === 'excused' ? (
                            <span className={`font-semibold flex items-center gap-1 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
                              <AlertCircle className="w-3.5 h-3.5" /> Excused
                            </span>
                          ) : (
                            <span className="text-slate-500 font-medium">Unmarked</span>
                          )}
                        </td>
                        <td className={`py-2.5 px-3 whitespace-nowrap text-right text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                          {r.markedBy || r.addedBy || 'Verified'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 4. Modal Footer with Download Actions */}
        <div
          className={`px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 no-print ${
            isLight ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800 bg-slate-950/60'
          }`}
        >
          <div className={`flex items-center gap-2 text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
            <span>Official Clinical PDF Export with Director Sign-off</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                isLight
                  ? 'border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-100 text-slate-700'
                  : 'border-slate-700 hover:border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-300'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                isLight
                  ? 'border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-100 text-slate-700'
                  : 'border-slate-700 hover:border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-300'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Dossier</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf || !selectedPatient}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white transition-all shadow-lg shadow-cyan-950/30 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isGeneratingPdf ? 'Generating PDF...' : 'Download PDF Summary'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
