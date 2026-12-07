import React, { useState, useMemo, useEffect } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  TrendingUp,
  Users,
  Clock,
  Award,
  CheckCircle2,
  PieChart as PieIcon,
  BarChart3,
  Layers,
  RefreshCw,
  Building2,
  Building,
  Star,
} from 'lucide-react';
import { ScheduleMap, TherapistSchedule, DAYS_LIST, PortalTheme, BranchId, normalizeBranchId } from '../types';
import { isParentScheduleEntry } from '../utils/scheduleUtils';

interface ScheduleAnalyticsDashboardProps {
  schedules: ScheduleMap;
  selectedTherapistKey: string;
  onSelectTherapist: (key: string) => void;
  theme?: PortalTheme;
  isOpenAsModal?: boolean;
  onClose?: () => void;
  activeBranch?: BranchId;
}

export const ScheduleAnalyticsDashboard: React.FC<ScheduleAnalyticsDashboardProps> = ({
  schedules,
  selectedTherapistKey,
  onSelectTherapist,
  theme,
  isOpenAsModal = false,
  onClose,
  activeBranch = 'all',
}) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const isWarmLinen = theme === 'warm-linen';
  const isObsidian = theme === 'obsidian';

  // Scope filter: 'all' (Clinic-wide) or 'therapist' (Individual selected)
  const [scope, setScope] = useState<'all' | 'therapist'>('all');
  const [activeDepartment, setActiveDepartment] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<BranchId>(activeBranch || 'all');
  const [chartViewMode, setChartViewMode] = useState<'volume' | 'rate'>('volume');

  // Sync if parent branch changes
  useEffect(() => {
    if (activeBranch) {
      setBranchFilter(activeBranch);
    }
  }, [activeBranch]);

  // Convert schedules map to list (strictly clinical specialists only)
  const therapistList = useMemo(() => {
    return (Object.values(schedules || {}) as TherapistSchedule[])
      .filter((t) => t && !isParentScheduleEntry(t.key, t))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [schedules]);

  // Available departments
  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    therapistList.forEach((t) => {
      if (t.department && t.department.trim()) {
        set.add(t.department.trim());
      }
    });
    return Array.from(set).sort();
  }, [therapistList]);

  // Active therapist object
  const currentTherapist = schedules[selectedTherapistKey] || therapistList[0];

  // Filtered therapists based on department filter, branch filter, and scope
  const targetTherapists = useMemo(() => {
    if (scope === 'therapist') {
      return currentTherapist ? [currentTherapist] : [];
    }
    let list = therapistList;
    if (branchFilter !== 'all') {
      list = list.filter((t) => normalizeBranchId(t.branch) === branchFilter);
    }
    if (activeDepartment !== 'all') {
      list = list.filter(
        (t) => (t.department || '').trim().toLowerCase() === activeDepartment.toLowerCase()
      );
    }
    return list;
  }, [scope, currentTherapist, activeDepartment, branchFilter, therapistList]);

  // Campus Branch Comparison: Johar Main Branch vs PECHS Branch
  const branchComparison = useMemo(() => {
    let joharSlots = 0;
    let joharBooked = 0;
    let joharTherapists = 0;
    let pechsSlots = 0;
    let pechsBooked = 0;
    let pechsTherapists = 0;

    therapistList.forEach((t) => {
      const isPechs = (t.branch || '').toLowerCase().includes('pechs');
      if (isPechs) {
        pechsTherapists++;
      } else {
        joharTherapists++;
      }

      (t.slots || []).forEach((slot) => {
        DAYS_LIST.forEach((d) => {
          const val = (slot[d.key] || '').trim();
          const isBreak = slot.isBreak || val.toUpperCase().includes('BREAK');
          if (!isBreak) {
            if (isPechs) {
              pechsSlots++;
              if (val) pechsBooked++;
            } else {
              joharSlots++;
              if (val) joharBooked++;
            }
          }
        });
      });
    });

    const joharRate = joharSlots > 0 ? Math.round((joharBooked / joharSlots) * 100) : 0;
    const pechsRate = pechsSlots > 0 ? Math.round((pechsBooked / pechsSlots) * 100) : 0;

    return {
      johar: { slots: joharSlots, booked: joharBooked, therapists: joharTherapists, rate: joharRate },
      pechs: { slots: pechsSlots, booked: pechsBooked, therapists: pechsTherapists, rate: pechsRate },
    };
  }, [therapistList]);

  // 1. Overall Summary KPIs
  const summaryKpis = useMemo(() => {
    let totalSlots = 0;
    let bookedSlots = 0;
    let breakSlots = 0;
    let vacantSlots = 0;
    const uniquePatients = new Set<string>();

    targetTherapists.forEach((t) => {
      (t.slots || []).forEach((slot) => {
        DAYS_LIST.forEach((d) => {
          totalSlots++;
          const val = (slot[d.key] || '').trim();
          const isBreak = slot.isBreak || val.toUpperCase().includes('BREAK');

          if (isBreak) {
            breakSlots++;
          } else if (val) {
            bookedSlots++;
            uniquePatients.add(val.toLowerCase());
          } else {
            vacantSlots++;
          }
        });
      });
    });

    const activeCapacity = totalSlots - breakSlots;
    const utilizationRate = activeCapacity > 0 ? Math.round((bookedSlots / activeCapacity) * 100) : 0;

    return {
      totalSlots,
      bookedSlots,
      breakSlots,
      vacantSlots,
      activeCapacity,
      utilizationRate,
      uniquePatientCount: uniquePatients.size,
      therapistCount: targetTherapists.length,
    };
  }, [targetTherapists]);

  // 2. Weekly Session Booking Trends (Day by Day)
  const weeklyTrendsData = useMemo(() => {
    return DAYS_LIST.map((day) => {
      let dayBooked = 0;
      let dayVacant = 0;
      let dayBreak = 0;
      const dayPatients = new Set<string>();

      targetTherapists.forEach((t) => {
        (t.slots || []).forEach((slot) => {
          const val = (slot[day.key] || '').trim();
          const isBreak = slot.isBreak || val.toUpperCase().includes('BREAK');

          if (isBreak) {
            dayBreak++;
          } else if (val) {
            dayBooked++;
            dayPatients.add(val.toLowerCase());
          } else {
            dayVacant++;
          }
        });
      });

      const dayTotal = dayBooked + dayVacant;
      const dayRate = dayTotal > 0 ? Math.round((dayBooked / dayTotal) * 100) : 0;

      return {
        day: day.shortLabel,
        fullDay: day.label,
        booked: dayBooked,
        vacant: dayVacant,
        break: dayBreak,
        totalCapacity: dayBooked + dayVacant + dayBreak,
        occupancyRate: dayRate,
        patientCount: dayPatients.size,
      };
    });
  }, [targetTherapists]);

  // 3. Therapist Capacity Usage Comparison
  const therapistCapacityData = useMemo(() => {
    return therapistList.map((t) => {
      let booked = 0;
      let vacant = 0;
      let breaks = 0;
      const patients = new Set<string>();

      (t.slots || []).forEach((slot) => {
        DAYS_LIST.forEach((d) => {
          const val = (slot[d.key] || '').trim();
          const isBreak = slot.isBreak || val.toUpperCase().includes('BREAK');
          if (isBreak) {
            breaks++;
          } else if (val) {
            booked++;
            patients.add(val.toLowerCase());
          } else {
            vacant++;
          }
        });
      });

      const clinicalCapacity = booked + vacant;
      const utilization = clinicalCapacity > 0 ? Math.round((booked / clinicalCapacity) * 100) : 0;

      // Status indicator
      let status: 'optimal' | 'high' | 'available' = 'optimal';
      if (utilization >= 85) status = 'high';
      else if (utilization < 55) status = 'available';

      return {
        key: t.key,
        name: t.title.replace('MS ', '').replace('MR ', '').replace('DR ', ''),
        fullName: t.title,
        department: t.department || 'General',
        booked,
        vacant,
        breaks,
        clinicalCapacity,
        utilization,
        uniquePatients: patients.size,
        status,
        isSelected: t.key === selectedTherapistKey,
      };
    }).sort((a, b) => b.utilization - a.utilization);
  }, [therapistList, selectedTherapistKey]);

  // 4. Department Distribution for Pie Chart
  const departmentBreakdownData = useMemo(() => {
    const deptMap: Record<string, { booked: number; total: number; therapists: number }> = {};

    therapistList.forEach((t) => {
      const dept = t.department || 'General Therapy';
      if (!deptMap[dept]) {
        deptMap[dept] = { booked: 0, total: 0, therapists: 0 };
      }
      deptMap[dept].therapists++;

      (t.slots || []).forEach((slot) => {
        DAYS_LIST.forEach((d) => {
          const val = (slot[d.key] || '').trim();
          const isBreak = slot.isBreak || val.toUpperCase().includes('BREAK');
          if (!isBreak) {
            deptMap[dept].total++;
            if (val) deptMap[dept].booked++;
          }
        });
      });
    });

    const colors = ['#06b6d4', '#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6'];

    return Object.entries(deptMap)
      .map(([name, data], idx) => ({
        name,
        value: data.booked,
        total: data.total,
        therapists: data.therapists,
        rate: data.total > 0 ? Math.round((data.booked / data.total) * 100) : 0,
        color: colors[idx % colors.length],
      }))
      .filter((d) => d.total > 0)
      .sort((a, b) => b.value - a.value);
  }, [therapistList]);

  // 5. Hourly Booking Heatmap / Slot-Time Distribution
  const hourlyDistributionData = useMemo(() => {
    const hourMap: Record<string, { booked: number; total: number }> = {};

    targetTherapists.forEach((t) => {
      (t.slots || []).forEach((slot) => {
        const timeStr = slot.time || '';
        // Extract start hour e.g. "09:00 AM" or "10:30 AM"
        const match = timeStr.match(/^(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
        const label = match ? match[1].toUpperCase() : 'Scheduled';

        if (!hourMap[label]) {
          hourMap[label] = { booked: 0, total: 0 };
        }

        DAYS_LIST.forEach((d) => {
          const val = (slot[d.key] || '').trim();
          const isBreak = slot.isBreak || val.toUpperCase().includes('BREAK');
          if (!isBreak) {
            hourMap[label].total++;
            if (val) hourMap[label].booked++;
          }
        });
      });
    });

    return Object.entries(hourMap)
      .map(([time, data]) => ({
        time,
        booked: data.booked,
        vacant: data.total - data.booked,
        occupancy: data.total > 0 ? Math.round((data.booked / data.total) * 100) : 0,
      }))
      .sort((a, b) => {
        // Natural chronological sort
        const parseTime = (t: string) => {
          const m = t.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
          if (!m) return 0;
          let h = parseInt(m[1], 10);
          const min = parseInt(m[2], 10);
          const period = m[3].toUpperCase();
          if (period === 'PM' && h !== 12) h += 12;
          if (period === 'AM' && h === 12) h = 0;
          return h * 60 + min;
        };
        return parseTime(a.time) - parseTime(b.time);
      });
  }, [targetTherapists]);

  // Chart theme colors
  const strokeColor = isLight ? '#cbd5e1' : '#334155';
  const textColor = isLight ? '#64748b' : '#94a3b8';
  const gridColor = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';

  return (
    <div
      className={`rounded-3xl border transition-all ${
        isLight
          ? 'bg-white border-slate-200 shadow-xl'
          : 'bg-slate-900/95 border-slate-800 shadow-2xl backdrop-blur-md'
      } ${isOpenAsModal ? 'p-6 max-h-[90vh] overflow-y-auto' : 'p-5 sm:p-6 mb-6'}`}
    >
      {/* Header Bar */}
      <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b mb-6 ${isLight ? 'border-slate-200' : 'border-slate-800/80'}`}>
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-2xl border shrink-0 ${isLight ? 'bg-cyan-50 border-cyan-200 text-cyan-700' : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'}`}>
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-lg sm:text-xl font-black tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Session Booking Trends & Capacity Analytics
              </h2>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${isLight ? 'bg-cyan-50 text-cyan-800 border-cyan-200' : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'}`}>
                Live Analytics
              </span>
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'} mt-0.5`}>
              Weekly slot occupancy, therapist caseload distribution, and peak demand overview
            </p>
          </div>
        </div>

        {/* View Controls & Filter Options */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Branch Filter Switcher */}
          <div className={`p-1 rounded-xl flex items-center border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
            <button
              type="button"
              onClick={() => setBranchFilter('all')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                branchFilter === 'all'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setBranchFilter('johar')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                branchFilter === 'johar'
                  ? 'bg-emerald-600 text-white shadow-xs font-black'
                  : isLight
                  ? 'text-amber-700 hover:text-amber-900'
                  : 'text-amber-400/90 hover:text-amber-300'
              }`}
              title="Johar Branch (Main Branch & Head Office)"
            >
              <Star className={`w-3 h-3 ${branchFilter === 'johar' ? 'text-amber-200 fill-amber-200' : 'text-amber-500 fill-amber-500'}`} />
              <span>Johar Main</span>
            </button>
            <button
              type="button"
              onClick={() => setBranchFilter('pechs')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                branchFilter === 'pechs'
                  ? 'bg-cyan-600 text-white shadow-xs font-black'
                  : isLight
                  ? 'text-cyan-700 hover:text-cyan-900'
                  : 'text-cyan-400/90 hover:text-cyan-300'
              }`}
              title="PECHS Branch Campus"
            >
              <Building2 className={`w-3 h-3 ${branchFilter === 'pechs' ? 'text-white' : isLight ? 'text-cyan-600' : 'text-cyan-300'}`} />
              <span>PECHS</span>
            </button>
          </div>

          {/* Scope Segmented Switcher */}
          <div className={`p-1 rounded-xl flex items-center border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scope === 'all'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Clinic-Wide
            </button>
            <button
              type="button"
              onClick={() => setScope('therapist')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scope === 'therapist'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Active Specialist
            </button>
          </div>

          {/* Department Filter (Visible when scope is all) */}
          {scope === 'all' && departmentOptions.length > 0 && (
            <select
              value={activeDepartment}
              onChange={(e) => setActiveDepartment(e.target.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors focus:outline-none cursor-pointer ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-800 focus:border-cyan-500'
                  : 'bg-slate-950 border-slate-800 text-slate-200 focus:border-cyan-500'
              }`}
              title="Filter by Clinical Department"
            >
              <option value="all">All Departments ({departmentOptions.length})</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          )}

          {/* Rate vs Volume Switcher */}
          <button
            type="button"
            onClick={() => setChartViewMode(chartViewMode === 'volume' ? 'rate' : 'volume')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
              isLight
                ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
            title="Toggle between session slot counts and utilization percentage"
          >
            <RefreshCw className={`w-3 h-3 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
            <span>{chartViewMode === 'volume' ? 'View Occupancy %' : 'View Slot Counts'}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isLight ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200' : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* KPI Headline Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
        {/* Metric 1: Booked Sessions */}
        <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'}`}>
          <div className={`flex items-center justify-between text-xs font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span>Booked Sessions</span>
            <CheckCircle2 className={`w-3.5 h-3.5 ${isLight ? 'text-cyan-600' : 'text-cyan-400'}`} />
          </div>
          <div className={`text-2xl font-black font-mono tabular-nums tracking-tight ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`}>
            {summaryKpis.bookedSlots}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Active patient therapy
          </div>
        </div>

        {/* Metric 2: Utilization Rate */}
        <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'}`}>
          <div className={`flex items-center justify-between text-xs font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span>Capacity Utilization</span>
            <TrendingUp className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
          </div>
          <div className={`text-2xl font-black font-mono tabular-nums tracking-tight ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
            {summaryKpis.utilizationRate}%
          </div>
          <div className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Of clinical appointments
          </div>
        </div>

        {/* Metric 3: Vacant Slots */}
        <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'}`}>
          <div className={`flex items-center justify-between text-xs font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span>Vacant Slots</span>
            <Clock className={`w-3.5 h-3.5 ${isLight ? 'text-blue-600' : 'text-blue-400'}`} />
          </div>
          <div className={`text-2xl font-black font-mono tabular-nums tracking-tight ${isLight ? 'text-blue-700' : 'text-blue-400'}`}>
            {summaryKpis.vacantSlots}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Ready for triage allocation
          </div>
        </div>

        {/* Metric 4: Unique Patients */}
        <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'}`}>
          <div className={`flex items-center justify-between text-xs font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span>Unique Patients</span>
            <Users className={`w-3.5 h-3.5 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
          </div>
          <div className={`text-2xl font-black font-mono tabular-nums tracking-tight ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`}>
            {summaryKpis.uniquePatientCount}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Enrolled this week
          </div>
        </div>

        {/* Metric 5: Total Capacity */}
        <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'}`}>
          <div className={`flex items-center justify-between text-xs font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span>Weekly Capacity</span>
            <Layers className={`w-3.5 h-3.5 ${isLight ? 'text-violet-600' : 'text-violet-400'}`} />
          </div>
          <div className={`text-2xl font-black font-mono tabular-nums tracking-tight ${isLight ? 'text-violet-700' : 'text-violet-400'}`}>
            {summaryKpis.activeCapacity}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Total clinical slots
          </div>
        </div>

        {/* Metric 6: Monitored Therapists */}
        <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'}`}>
          <div className={`flex items-center justify-between text-xs font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span>Specialists</span>
            <Award className={`w-3.5 h-3.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
          </div>
          <div className={`text-2xl font-black font-mono tabular-nums tracking-tight ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
            {summaryKpis.therapistCount}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {scope === 'therapist' ? currentTherapist?.title : 'Active clinical team'}
          </div>
        </div>
      </div>

      {/* Campus Branch Capacity Comparison: Johar Main Branch vs PECHS Branch */}
      <div className={`mb-6 p-4 sm:p-5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800/80'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Building2 className={`w-4 h-4 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`} />
            <h4 className={`text-xs sm:text-sm font-extrabold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              Campus Branch Capacity Comparison: Johar Main Branch vs. PECHS Branch
            </h4>
          </div>
          <span className={`text-[10px] font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Real-time multi-branch capacity & occupancy overview
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Johar Branch Card (Main Branch) */}
          <div className={`p-3.5 rounded-xl border ${
            isLight
              ? 'border-amber-300 bg-gradient-to-br from-amber-50 to-white'
              : 'border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-emerald-500/5 to-transparent'
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                <span className={`text-xs font-black ${isLight ? 'text-amber-900' : 'text-amber-300'}`}>Johar Branch</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded font-black border ${
                  isLight
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-amber-400/20 text-amber-200 border-amber-400/40'
                }`}>
                  HEAD OFFICE / MAIN
                </span>
              </div>
              <span className={`text-xs font-mono font-bold border px-2 py-0.5 rounded-md tabular-nums ${
                isLight
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                  : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
              }`}>
                {branchComparison.johar.rate}% Occupancy
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-center font-mono tabular-nums">
              <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-amber-200/80' : 'bg-black/20 border-slate-800/50'}`}>
                <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Specialists</div>
                <div className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{branchComparison.johar.therapists}</div>
              </div>
              <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-amber-200/80' : 'bg-black/20 border-slate-800/50'}`}>
                <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Booked Slots</div>
                <div className={`text-sm font-bold ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>{branchComparison.johar.booked}</div>
              </div>
              <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-amber-200/80' : 'bg-black/20 border-slate-800/50'}`}>
                <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Capacity</div>
                <div className={`text-sm font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>{branchComparison.johar.slots}</div>
              </div>
            </div>
          </div>

          {/* PECHS Branch Card */}
          <div className={`p-3.5 rounded-xl border ${
            isLight
              ? 'border-cyan-300 bg-gradient-to-br from-cyan-50 to-white'
              : 'border-cyan-500/40 bg-gradient-to-br from-cyan-500/10 via-blue-500/5 to-transparent'
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Building className={`w-4 h-4 ${isLight ? 'text-cyan-700' : 'text-cyan-400'}`} />
                <span className={`text-xs font-black ${isLight ? 'text-cyan-900' : 'text-cyan-300'}`}>PECHS Branch</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded font-black border ${
                  isLight
                    ? 'bg-cyan-100 text-cyan-900 border-cyan-300'
                    : 'bg-cyan-400/20 text-cyan-200 border-cyan-400/40'
                }`}>
                  CAMPUS
                </span>
              </div>
              <span className={`text-xs font-mono font-bold border px-2 py-0.5 rounded-md tabular-nums ${
                isLight
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                  : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
              }`}>
                {branchComparison.pechs.rate}% Occupancy
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-center font-mono tabular-nums">
              <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-cyan-200/80' : 'bg-black/20 border-slate-800/50'}`}>
                <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Specialists</div>
                <div className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{branchComparison.pechs.therapists}</div>
              </div>
              <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-cyan-200/80' : 'bg-black/20 border-slate-800/50'}`}>
                <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Booked Slots</div>
                <div className={`text-sm font-bold ${isLight ? 'text-cyan-700' : 'text-cyan-300'}`}>{branchComparison.pechs.booked}</div>
              </div>
              <div className={`p-2 rounded-lg border ${isLight ? 'bg-white border-cyan-200/80' : 'bg-black/20 border-slate-800/50'}`}>
                <div className={`text-[10px] font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>Total Capacity</div>
                <div className={`text-sm font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>{branchComparison.pechs.slots}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* CHART 1: Weekly Session Booking Trends (Day by Day) */}
        <div
          className={`lg:col-span-7 p-5 rounded-2xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800/80'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className={`text-sm sm:text-base font-extrabold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                <span>Weekly Session Booking Trends (Monday - Saturday)</span>
              </h3>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
                {scope === 'all'
                  ? 'Clinic-wide daily session intake progression'
                  : `Daily trend for ${currentTherapist?.title || 'Selected Specialist'}`}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium">
              <span className="flex items-center gap-1.5 text-cyan-400">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                <span>Booked</span>
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
                <span>Vacant</span>
              </span>
              <span className="flex items-center gap-1.5 text-amber-400">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span>Break</span>
              </span>
            </div>
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartViewMode === 'volume' ? (
                <AreaChart data={weeklyTrendsData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="bookedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.05} />
                    </linearGradient>
                    <linearGradient id="vacantGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="day" stroke={textColor} tick={{ fontSize: 11, fontWeight: 600 }} />
                  <YAxis stroke={textColor} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLight ? '#ffffff' : '#090d16',
                      borderColor: isLight ? '#e2e8f0' : '#1e293b',
                      borderRadius: '16px',
                      color: isLight ? '#0f172a' : '#f8fafc',
                      boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
                      padding: '12px',
                    }}
                    formatter={(val: any, name: any) => {
                      if (name === 'booked') return [`${val} Sessions`, 'Booked Patient Sessions'];
                      if (name === 'vacant') return [`${val} Slots`, 'Available Open Slots'];
                      if (name === 'break') return [`${val} Slots`, 'Clinical Break'];
                      return [val, name];
                    }}
                    labelFormatter={(label) => {
                      const item = weeklyTrendsData.find((d) => d.day === label);
                      return `${item?.fullDay || label} (${item?.occupancyRate || 0}% Occupancy)`;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="booked"
                    stroke="#06b6d4"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#bookedGrad)"
                    name="booked"
                  />
                  <Area
                    type="monotone"
                    dataKey="vacant"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fillOpacity={1}
                    fill="url(#vacantGrad)"
                    name="vacant"
                  />
                </AreaChart>
              ) : (
                <BarChart data={weeklyTrendsData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="day" stroke={textColor} tick={{ fontSize: 11, fontWeight: 600 }} />
                  <YAxis stroke={textColor} tick={{ fontSize: 11 }} unit="%" domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLight ? '#ffffff' : '#090d16',
                      borderColor: isLight ? '#e2e8f0' : '#1e293b',
                      borderRadius: '16px',
                      color: isLight ? '#0f172a' : '#f8fafc',
                      boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
                    }}
                    formatter={(val: any) => [`${val}%`, 'Occupancy Rate']}
                  />
                  <Bar dataKey="occupancyRate" fill="#10b981" radius={[8, 8, 0, 0]} name="Occupancy %" />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 2: Department Share / Caseload Distribution (Pie/Donut) */}
        <div
          className={`lg:col-span-5 p-5 rounded-2xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800/80'
          }`}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className={`text-sm sm:text-base font-extrabold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <PieIcon className="w-4 h-4 text-indigo-400" />
                <span>Departmental Session Share</span>
              </h3>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
                Session volume allocated across therapy specialties
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-lg border border-indigo-500/20">
              {departmentBreakdownData.length} Depts
            </span>
          </div>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={departmentBreakdownData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {departmentBreakdownData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: isLight ? '#ffffff' : '#090d16',
                    borderColor: isLight ? '#e2e8f0' : '#1e293b',
                    borderRadius: '16px',
                    color: isLight ? '#0f172a' : '#f8fafc',
                    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
                  }}
                  formatter={(val: any, name: any, item: any) => [
                    `${val} Sessions (${item.payload.rate}% capacity)`,
                    item.payload.name,
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Department Legend Items */}
          <div className={`grid grid-cols-2 gap-2 mt-2 pt-3 border-t max-h-[90px] overflow-y-auto ${isLight ? 'border-slate-200' : 'border-slate-800/60'}`}>
            {departmentBreakdownData.map((dept) => (
              <div key={dept.name} className="flex items-center justify-between text-xs">
                <span className={`flex items-center gap-1.5 truncate ${isLight ? 'text-slate-700 font-medium' : 'text-slate-300'}`}>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dept.color }} />
                  <span className="truncate">{dept.name}</span>
                </span>
                <span className={`font-mono font-bold tabular-nums shrink-0 ml-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {dept.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* CHART 3: Therapist Capacity Usage (Horizontal/Vertical Bar Comparison) */}
        <div
          className={`lg:col-span-12 p-5 rounded-2xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800/80'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <div className="flex items-center gap-2">
                <h3 className={`text-sm sm:text-base font-extrabold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  <Award className="w-4 h-4 text-emerald-400" />
                  <span>Therapist Capacity Usage & Workload Matrix</span>
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Click any specialist to jump to their schedule
                </span>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
                Individual specialist slot utilization, booked patient sessions vs open triage capacity
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1 text-emerald-400">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>Booked Sessions</span>
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                <span>Vacant Slots</span>
              </span>
            </div>
          </div>

          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={therapistCapacityData}
                margin={{ top: 10, right: 10, left: -10, bottom: 40 }}
                onClick={(e: any) => {
                  if (e && e.activePayload && e.activePayload.length > 0) {
                    const key = e.activePayload[0].payload.key;
                    if (key) onSelectTherapist(key);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke={textColor}
                  interval={0}
                  angle={-30}
                  textAnchor="end"
                  tick={{ fontSize: 10, fontWeight: 700 }}
                  height={55}
                />
                <YAxis stroke={textColor} tick={{ fontSize: 11 }} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                  contentStyle={{
                    backgroundColor: isLight ? '#ffffff' : '#090d16',
                    borderColor: isLight ? '#e2e8f0' : '#1e293b',
                    borderRadius: '16px',
                    color: isLight ? '#0f172a' : '#f8fafc',
                    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
                  }}
                  formatter={(val: any, name: any, item: any) => {
                    if (name === 'booked') return [`${val} Slots`, 'Booked Sessions'];
                    if (name === 'vacant') return [`${val} Slots`, 'Vacant Open Slots'];
                    return [val, name];
                  }}
                  labelFormatter={(label, payload) => {
                    const therapist = payload[0]?.payload;
                    return `${therapist?.fullName || label} • ${therapist?.department || 'General'} (${therapist?.utilization || 0}% Occupied)`;
                  }}
                />
                <Bar
                  dataKey="booked"
                  stackId="a"
                  fill="#06b6d4"
                  radius={[0, 0, 0, 0]}
                  name="booked"
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="vacant"
                  stackId="a"
                  fill="#1e293b"
                  radius={[6, 6, 0, 0]}
                  name="vacant"
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Quick Specialist Workload Strip */}
          <div className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 mt-4 pt-4 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/60'}`}>
            {therapistCapacityData.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => onSelectTherapist(t.key)}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  t.isSelected
                    ? isLight
                      ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-400'
                      : 'border-cyan-400 bg-cyan-950/40 ring-1 ring-cyan-400/50'
                    : isLight
                    ? 'border-slate-200 bg-white hover:border-slate-300'
                    : 'border-slate-800/80 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className={`text-xs font-black truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>{t.fullName}</span>
                  <span
                    className={`text-[9px] font-bold tabular-nums px-1.5 py-0.2 rounded-full ${
                      t.status === 'high'
                        ? isLight ? 'bg-rose-100 text-rose-800' : 'bg-red-500/20 text-red-300'
                        : t.status === 'optimal'
                        ? isLight ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-500/20 text-emerald-300'
                        : isLight ? 'bg-sky-100 text-sky-800' : 'bg-blue-500/20 text-blue-300'
                    }`}
                  >
                    {t.utilization}%
                  </span>
                </div>
                <div className={`flex items-center justify-between text-[10px] font-mono tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  <span>{t.booked} / {t.clinicalCapacity} booked</span>
                  <span className={`truncate ml-1 ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>{t.department}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* CHART 4: Peak Hours & Time-of-Day Distribution */}
        {hourlyDistributionData.length > 0 && (
          <div
            className={`lg:col-span-12 p-5 rounded-2xl border ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800/80'
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className={`text-sm sm:text-base font-extrabold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  <Clock className="w-4 h-4 text-cyan-400" />
                  <span>Time-Slot Demand Heatmap & Hourly Density</span>
                </h3>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
                  Session distribution across operating clinic hours to optimize therapist roster scheduling
                </p>
              </div>
            </div>

            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyDistributionData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="time"
                    stroke={textColor}
                    tick={{ fontSize: 10, fontWeight: 600 }}
                    angle={-25}
                    textAnchor="end"
                  />
                  <YAxis stroke={textColor} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLight ? '#ffffff' : '#090d16',
                      borderColor: isLight ? '#e2e8f0' : '#1e293b',
                      borderRadius: '16px',
                      color: isLight ? '#0f172a' : '#f8fafc',
                      boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
                    }}
                    formatter={(val: any, name: any) => {
                      if (name === 'booked') return [`${val} Sessions`, 'Active Bookings'];
                      if (name === 'vacant') return [`${val} Slots`, 'Open Opportunities'];
                      return [val, name];
                    }}
                  />
                  <Bar dataKey="booked" fill="#06b6d4" radius={[6, 6, 0, 0]} name="booked" />
                  <Bar dataKey="vacant" fill="#334155" radius={[6, 6, 0, 0]} name="vacant" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
