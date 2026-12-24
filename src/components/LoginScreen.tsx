<div className="flex justify-center mb-4">
              <div
                className={`portal-logo-box p-3 rounded-2xl shadow-md border flex items-center justify-center ${
                  isLight
                    ? 'bg-slate-100 border-slate-200'
                    : 'bg-slate-950/80 border-slate-700/80'
                }`}
              >
                {logoFailed ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 text-white font-extrabold text-sm tracking-wide">
                    <span>TH</span>
                    <span className="text-xs font-semibold opacity-90">Therapy Hub</span>
                  </div>
                ) : (
                  <img
                    src={therapyHubLogo}
                    alt="Therapy Hub - All Therapies Under One Roof"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="max-h-16 w-auto max-w-full object-contain block rounded-lg"
                  />
                )}
              </div>
            </div>
