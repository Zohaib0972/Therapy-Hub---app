{/* 1. BRAND HEADER */}
        <div
          className={`p-4 border-b flex items-center justify-between shrink-0 ${
            isLight ? 'border-slate-200/90 bg-slate-50/80' : 'border-slate-800/90 bg-black/20'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-1 rounded-xl border flex items-center justify-center shrink-0 ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900/80 border-slate-700/70'
              }`}
            >
              <TherapyHubLogo
                variant="icon"
                size="sm"
                theme={theme}
                showSubtitle={false}
                className="gap-0"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold tracking-tight text-sm truncate">Therapy Hub</span>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400">
                  Portal
                </span>
              </div>
              <div
                className={`flex items-center gap-1 text-[11px] font-medium truncate mt-0.5 ${
                  isLight ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                <Building2 className="w-3 h-3 text-cyan-500 shrink-0" />
                <span className="truncate">
                  {activeBranch === 'johar'
                    ? 'Johar Main Branch'
                    : activeBranch === 'pechs'
                    ? 'PECHS Campus'
                    : 'All Clinic Campuses'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className={`lg:hidden p-1.5 rounded-xl transition-colors cursor-pointer ${
              isLight ? 'text-slate-500 hover:bg-slate-200' : 'text-slate-400 hover:bg-slate-800'
            }`}
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
