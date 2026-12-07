import React from 'react';
import {
  Building2,
  Star,
  MapPin,
  Clock,
  Phone,
  ArrowRight,
  ShieldCheck,
  ChevronRight,
  Users,
  KeyRound,
} from 'lucide-react';
import { PortalTheme } from '../types';

interface BranchGatewayScreenProps {
  onSelectBranch: (branchId: 'johar' | 'pechs') => void;
  onSelectAdminCentral?: () => void;
  onSelectParentPortal?: () => void;
  theme?: PortalTheme;
}

export const BranchGatewayScreen: React.FC<BranchGatewayScreenProps> = ({
  onSelectBranch,
  onSelectAdminCentral,
  onSelectParentPortal,
  theme,
}) => {
  const isWarmLinen = theme === 'warm-linen';
  const isLight = theme === 'clinical-light' || isWarmLinen;

  const pageBg = isWarmLinen
    ? 'bg-[#fcfbf7] text-stone-900'
    : isLight
    ? 'bg-slate-50 text-slate-900'
    : 'bg-gradient-to-br from-[#050814] via-[#091124] to-[#040716] text-white';

  const cardBase = isWarmLinen
    ? 'bg-white border-stone-200 hover:shadow-xl'
    : isLight
    ? 'bg-white border-slate-200 hover:shadow-xl'
    : 'bg-slate-900/95 border-slate-800 hover:shadow-2xl';

  return (
    <div
      className={`min-h-screen flex flex-col items-center justify-between p-4 sm:p-6 md:p-8 selection:bg-cyan-500 selection:text-white relative overflow-hidden ${pageBg}`}
    >
      {/* Subtle ambient background accents */}
      <div
        className={`absolute -top-32 -left-32 w-96 h-96 rounded-full blur-3xl pointer-events-none ${
          isLight ? 'bg-emerald-500/8' : 'bg-emerald-500/10'
        }`}
      />
      <div
        className={`absolute -bottom-32 -right-32 w-96 h-96 rounded-full blur-3xl pointer-events-none ${
          isLight ? 'bg-cyan-500/8' : 'bg-cyan-500/10'
        }`}
      />

      {/* Step 1: Top Header & Branding */}
      <div className="w-full max-w-5xl mx-auto text-center pt-4 sm:pt-6 relative z-10">
        <div className="flex justify-center mb-5">
          <div
            className={`p-3 rounded-3xl bg-white border inline-block ${
              isLight ? 'border-slate-200 shadow-lg' : 'border-slate-200 shadow-2xl shadow-cyan-950/60'
            }`}
          >
            <img
                src="/Therapy-Hub---app/therapy-hub-logo.jpg}
                alt="Therapy Hub - All Therapies Under One Roof"
                referrerPolicy="no-referrer"
                className="h-16 sm:h-20 w-auto object-contain"
/>
            />
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs mb-3 ${
            isLight
              ? 'bg-white border-slate-200 text-slate-700 shadow-xs'
              : 'bg-slate-900/90 border-slate-700/80 text-slate-300 shadow-inner'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="font-bold tracking-wide">CLINICAL NETWORK GATEWAY</span>
          <span className={isLight ? 'text-slate-300' : 'text-slate-500'}>•</span>
          <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>Karachi, Pakistan</span>
        </div>

        <h1
          className={`text-2xl sm:text-4xl md:text-5xl font-black tracking-tight ${
            isLight ? 'text-slate-900' : 'text-white'
          }`}
        >
          Select Campus Branch
        </h1>
        <p
          className={`text-sm sm:text-base mt-2 max-w-xl mx-auto font-medium ${
            isLight ? 'text-slate-600' : 'text-slate-400'
          }`}
        >
          Choose the Therapy Hub facility or family portal you are accessing today to view rosters, manage sessions, or check fee receipts.
        </p>
      </div>

      {/* Step 2: Campus Selection & Family Portal */}
      <div className="w-full max-w-5xl mx-auto my-8 relative z-10 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-stretch">
          {/* 1. JOHAR BRANCH (MAIN BRANCH & HEAD OFFICE) */}
          <div
            onClick={() => onSelectBranch('johar')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelectBranch('johar')}
            className={`group relative rounded-3xl p-6 sm:p-8 border-2 transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden text-left shadow-xl ${cardBase} ${
              isLight ? 'border-amber-400/70 hover:border-amber-500' : 'border-amber-500/40 hover:border-amber-400'
            }`}
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-emerald-400 to-amber-500 rounded-full mb-5" />

            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${
                    isLight
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <span>HEAD OFFICE & MAIN BRANCH</span>
                </div>
                <span
                  className={`text-[11px] font-mono font-bold flex items-center gap-1.5 ${
                    isLight ? 'text-emerald-700' : 'text-emerald-400'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Operational
                </span>
              </div>

              <h2
                className={`text-2xl sm:text-3xl font-black transition-colors flex items-center gap-2 ${
                  isLight ? 'text-slate-900 group-hover:text-amber-700' : 'text-white group-hover:text-amber-300'
                }`}
              >
                Johar Branch
                <span className={`text-sm font-bold font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  (Main Campus)
                </span>
              </h2>
              <p className={`text-xs sm:text-sm mt-1.5 font-medium ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                Gulistan-e-Johar Central Rehabilitation & Multi-Disciplinary Pediatric Facility
              </p>

              <div className={`mt-5 space-y-2.5 text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      Block 13, Gulistan-e-Johar, Karachi
                    </span>
                    <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Head Office & Central Rehabilitation Center
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Mon - Sat • 09:00 AM to 08:00 PM</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-cyan-500 shrink-0" />
                  <span>+92 300 1234567 • johar.main@therapyhub.pk</span>
                </div>
              </div>

              <div className={`mt-5 pt-4 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/80'}`}>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider block mb-2 ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Key Departments & Services:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Sensory Gym & OT',
                    'Speech & Language (SLT)',
                    'Pediatric Physiotherapy',
                    'ABA Therapy',
                    'Clinical Assessments',
                    'Mini ERP & Head Office',
                  ].map((srv) => (
                    <span
                      key={srv}
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-md border ${
                        isLight
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-slate-800/80 text-slate-300 border-slate-700/60'
                      }`}
                    >
                      {srv}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-7 pt-2">
              <div className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-md transition-all">
                <span>Enter Johar Branch Portal</span>
                <ArrowRight className="w-4 h-4 text-slate-950" />
              </div>
            </div>
          </div>

          {/* 2. PECHS BRANCH (BRANCH CAMPUS) */}
          <div
            onClick={() => onSelectBranch('pechs')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelectBranch('pechs')}
            className={`group relative rounded-3xl p-6 sm:p-8 border-2 transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden text-left shadow-xl ${cardBase} ${
              isLight ? 'border-cyan-500/60 hover:border-cyan-600' : 'border-cyan-500/40 hover:border-cyan-400'
            }`}
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-500 rounded-full mb-5" />

            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${
                    isLight
                      ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                      : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>BRANCH CAMPUS</span>
                </div>
                <span
                  className={`text-[11px] font-mono font-bold flex items-center gap-1.5 ${
                    isLight ? 'text-cyan-700' : 'text-cyan-400'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-cyan-500" />
                  Operational
                </span>
              </div>

              <h2
                className={`text-2xl sm:text-3xl font-black transition-colors flex items-center gap-2 ${
                  isLight ? 'text-slate-900 group-hover:text-cyan-700' : 'text-white group-hover:text-cyan-300'
                }`}
              >
                PECHS Branch
                <span className={`text-sm font-bold font-sans ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  (Campus)
                </span>
              </h2>
              <p className={`text-xs sm:text-sm mt-1.5 font-medium ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                PECHS Dedicated Child Rehabilitation & Therapeutic Services Campus
              </p>

              <div className={`mt-5 space-y-2.5 text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                  <div>
                    <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      Block 2, PECHS, Karachi
                    </span>
                    <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Rehabilitation & Therapy Campus
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-cyan-500 shrink-0" />
                  <span>Mon - Sat • 10:00 AM to 07:00 PM</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span>+92 300 7654321 • pechs@therapyhub.pk</span>
                </div>
              </div>

              <div className={`mt-5 pt-4 border-t ${isLight ? 'border-slate-200' : 'border-slate-800/80'}`}>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider block mb-2 ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Key Departments & Services:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Occupational Therapy (OT)',
                    'Speech Pathology (SLT)',
                    'Special Education Support',
                    'Fine Motor Integration',
                    'Parent Counseling',
                    'Daily Attendance & Check-in',
                  ].map((srv) => (
                    <span
                      key={srv}
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-md border ${
                        isLight
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-slate-800/80 text-slate-300 border-slate-700/60'
                      }`}
                    >
                      {srv}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-7 pt-2">
              <div className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition-all">
                <span>Enter PECHS Branch Portal</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </div>
            </div>
          </div>
        </div>

        {/* 3. PARENT & FAMILY PORTAL (GRN ACCESS) */}
        {onSelectParentPortal && (
          <div
            onClick={onSelectParentPortal}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelectParentPortal()}
            className={`group rounded-3xl p-5 sm:p-6 border-2 shadow-xl transition-all duration-300 cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
              isLight
                ? 'bg-emerald-50/70 border-emerald-400/70 hover:border-emerald-600 text-slate-900'
                : 'bg-gradient-to-r from-emerald-950/50 via-slate-900/95 to-indigo-950/50 border-emerald-500/35 hover:border-emerald-400 text-white'
            }`}
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center text-white shadow-lg shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    className={`text-base sm:text-lg font-black transition-colors ${
                      isLight ? 'text-slate-900 group-hover:text-emerald-700' : 'text-white group-hover:text-emerald-300'
                    }`}
                  >
                    Parent Portal Login (GRN)
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black border ${
                      isLight
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    }`}
                  >
                    GR-1001+
                  </span>
                </div>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  Parents & guardians: sign in using your General Registration Number (GRN) and Password to check live schedules, leave alerts, fee receipts & notices.
                </p>
              </div>
            </div>

            <div className="px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 group-hover:from-emerald-500 group-hover:to-teal-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-md shrink-0 w-full sm:w-auto justify-center">
              <KeyRound className="w-4 h-4" />
              <span>Parent Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </div>
        )}
      </div>

      {/* Footer Security Notice & Admin Direct Link */}
      <div
        className={`w-full max-w-5xl mx-auto pt-4 pb-2 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs relative z-10 ${
          isLight ? 'border-slate-200 text-slate-600' : 'border-slate-800/80 text-slate-400'
        }`}
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-500" />
          <span>Biometric & GPS Enabled Clinical Platform • Official Therapy Hub Network</span>
        </div>

        <div className="flex items-center gap-2">
          <span className={isLight ? 'text-slate-500' : 'text-slate-500'}>Clinical Director / Lead Admin?</span>
          <button
            type="button"
            onClick={() => (onSelectAdminCentral ? onSelectAdminCentral() : onSelectBranch('johar'))}
            className={`font-bold underline underline-offset-2 flex items-center gap-1 cursor-pointer ${
              isLight ? 'text-amber-700 hover:text-amber-800' : 'text-amber-400 hover:text-amber-300'
            }`}
          >
            <span>Executive Head Office Login</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
