import React, { useEffect, useMemo, useState } from 'react';
import { PortalTheme } from '../types';
import therapyHubLogo from '../assets/images/therapy_hub_logo_1789477486381.jpg';

interface TherapyHubLogoProps {
  variant?: 'full' | 'compact' | 'icon' | 'badge';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  theme?: PortalTheme;
  showSubtitle?: boolean;
  showBrandName?: boolean;
  branchLabel?: string;
  brandName?: string;
  subtitle?: string;
  userName?: string;
}

const normalizeBaseUrl = (rawBase?: string): string => {
  if (!rawBase || rawBase === './') return './';
  return rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
};

export const TherapyHubLogo: React.FC<TherapyHubLogoProps> = ({
  variant = 'full',
  size = 'md',
  className = '',
  theme = 'executive',
  showSubtitle = true,
  showBrandName,
  branchLabel = 'PECHS',
  brandName = 'Therapy Hub',
  subtitle = 'All Therapies Under One Roof',
  userName,
}) => {
  const [srcIndex, setSrcIndex] = useState(0);
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';

  const candidateSources = useMemo(() => {
    const base = normalizeBaseUrl(import.meta.env?.BASE_URL);
    const list = [
      therapyHubLogo,
      `${base}therapy-hub-logo.jpg`,
      './therapy-hub-logo.jpg',
      '/Therapy-Hub---app/therapy-hub-logo.jpg',
    ];

    return list.filter(
      (src, index, arr): src is string =>
        typeof src === 'string' && src.trim().length > 0 && arr.indexOf(src) === index
    );
  }, []);

  const activeSrc = candidateSources[srcIndex] || '';
  const imgFailed = srcIndex >= candidateSources.length || !activeSrc;

  useEffect(() => {
    setSrcIndex(0);
  }, [variant, size, theme, branchLabel, candidateSources]);

  const sizeClasses =
    size === 'sm'
      ? { height: 'h-8', square: 'w-8 h-8' }
      : size === 'md'
      ? { height: 'h-11', square: 'w-11 h-11' }
      : size === 'lg'
      ? { height: 'h-16', square: 'w-16 h-16' }
      : { height: 'h-20', square: 'w-20 h-20' };

  const shouldShowBrandName =
    showBrandName !== undefined
      ? showBrandName
      : variant === 'full' || variant === 'compact' || variant === 'badge';

  const shouldShowSubtitle = variant === 'full' && showSubtitle;
  const isSquareVariant = variant === 'icon' || variant === 'badge';
  const safeBranch = (branchLabel || 'PECHS').trim();
  const safeBrand = (brandName || 'Therapy Hub').trim();

  return (
    <div className={`inline-flex items-center gap-3 shrink-0 min-w-0 ${className}`}>
      {!imgFailed ? (
        <div
          className={`relative overflow-hidden flex items-center justify-center shrink-0 transition-transform hover:scale-[1.02] ${
            isSquareVariant ? `rounded-2xl ${sizeClasses.square}` : 'rounded-xl'
          } ${
            isLight
              ? 'bg-slate-100/90 p-1 border border-slate-200/80 shadow-xs'
              : 'bg-slate-900/70 p-1 border border-white/15 shadow-sm'
          }`}
        >
          <img
            src={activeSrc}
            alt={`${safeBrand} - ${subtitle}`}
            referrerPolicy="no-referrer"
            decoding="async"
            className={
              isSquareVariant
                ? 'w-full h-full object-contain rounded-lg block'
                : `${sizeClasses.height} w-auto object-contain rounded-lg block`
            }
            onError={() => setSrcIndex((prev) => prev + 1)}
          />
        </div>
      ) : (
        <div className="flex flex-col items-center shrink-0">
          <div className="bg-[#0e2172] text-white px-3 py-1 rounded-full border border-blue-400/40 shadow-md flex flex-col items-center">
            <span className="text-[9px] font-extrabold tracking-tight text-[#ff7a38] uppercase">
              {subtitle}
            </span>
          </div>
          <span
            className={`font-black text-sm tracking-wider mt-0.5 ${
              isLight ? 'text-[#0e3b20]' : 'text-emerald-300'
            }`}
          >
            {safeBrand.toUpperCase()}
          </span>
        </div>
      )}

      {(shouldShowBrandName || shouldShowSubtitle || userName) && (
        <div className="flex flex-col text-left min-w-0">
          {shouldShowBrandName && (
            <div className="flex items-center gap-1.5">
              <span
                className={`font-black tracking-tight text-sm uppercase truncate ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {safeBrand}
              </span>
              {safeBranch && (
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                    isLight
                      ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                      : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
                  }`}
                >
                  {safeBranch}
                </span>
              )}
            </div>
          )}

          {shouldShowSubtitle && (
            <span
              className={`text-[10px] font-semibold tracking-wide truncate ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {subtitle}
            </span>
          )}

          {userName && (
            <span
              className={`text-[10px] font-medium truncate ${
                isLight ? 'text-slate-600' : 'text-slate-300'
              }`}
            >
              {userName}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
