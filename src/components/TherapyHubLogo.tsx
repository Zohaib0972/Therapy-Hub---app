import React, { useEffect, useState } from 'react';
import { PortalTheme } from '../types';
import therapyHubLogo from '../assets/images/therapy_hub_logo_1789477486381.jpg';

interface TherapyHubLogoProps {
  variant?: 'full' | 'compact' | 'icon' | 'badge';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  theme?: PortalTheme;
  showSubtitle?: boolean;
}

const FALLBACK_SOURCES: string[] = [therapyHubLogo].filter(Boolean);

export const TherapyHubLogo: React.FC<TherapyHubLogoProps> = ({
  variant = 'full',
  size = 'md',
  className = '',
  theme = 'executive',
  showSubtitle = true,
}) => {
  const [sourceIndex, setSourceIndex] = useState(0);
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';

  useEffect(() => {
    setSourceIndex(0);
  }, [variant, size, theme]);

  const sizeClasses =
    size === 'sm'
      ? { height: 'h-8', square: 'w-8 h-8' }
      : size === 'md'
      ? { height: 'h-11', square: 'w-11 h-11' }
      : size === 'lg'
      ? { height: 'h-16', square: 'w-16 h-16' }
      : { height: 'h-20', square: 'w-20 h-20' };

  const handleImageError = () => {
    setSourceIndex((prev) =>
      prev + 1 < FALLBACK_SOURCES.length ? prev + 1 : FALLBACK_SOURCES.length
    );
  };

  const showTextBlock =
    (variant === 'full' && showSubtitle) || variant === 'compact';

  const hasValidImage =
    FALLBACK_SOURCES.length > 0 && sourceIndex < FALLBACK_SOURCES.length;

  return (
    <div className={`inline-flex items-center gap-3 shrink-0 min-w-0 ${className}`}>
      {hasValidImage ? (
        <div
          className={`relative overflow-hidden flex items-center justify-center shrink-0 transition-transform hover:scale-[1.02] ${
            variant === 'icon' || variant === 'badge' ? 'rounded-full' : 'rounded-xl'
          } ${
            isLight
              ? 'bg-slate-100/90 p-1 border border-slate-200/80 shadow-xs'
              : 'bg-slate-900/70 p-1 border border-white/15 shadow-sm'
          }`}
        >
          <img
            key={`${FALLBACK_SOURCES[sourceIndex]}-${sourceIndex}`}
            src={FALLBACK_SOURCES[sourceIndex]}
            alt="Therapy Hub - All Therapies Under One Roof"
            referrerPolicy="no-referrer"
            decoding="async"
            className={`${sizeClasses.height} ${
              variant === 'icon' || variant === 'badge'
                ? `${sizeClasses.square} object-cover`
                : 'w-auto object-contain'
            } rounded-lg block`}
            onError={handleImageError}
          />
        </div>
      ) : (
        <div className="flex flex-col items-center shrink-0">
          <div className="bg-[#0e2172] text-white px-3 py-1 rounded-full border border-blue-400/40 shadow-md flex flex-col items-center">
            <div className="flex items-end justify-center gap-1 my-0.5">
              <span className="w-2.5 h-3 bg-emerald-400 rounded-t-sm" />
              <span className="w-3 h-4 bg-amber-400 rounded-t-sm" />
              <span className="w-3.5 h-5 bg-orange-500 rounded-t-sm" />
              <span className="w-3 h-4 bg-rose-500 rounded-t-sm" />
              <span className="w-2.5 h-3 bg-fuchsia-500 rounded-t-sm" />
            </div>
            <span className="text-[9px] font-extrabold tracking-tight text-[#ff7a38] uppercase">
              All Therapies Under One Roof
            </span>
          </div>
          <span
            className={`font-black text-sm tracking-wider mt-0.5 ${
              isLight ? 'text-[#0e3b20]' : 'text-emerald-300'
            }`}
          >
            THERAPY HUB
          </span>
        </div>
      )}

      {showTextBlock && (
        <div className="flex flex-col text-left min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-black tracking-tight text-sm uppercase truncate ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              Therapy Hub
            </span>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                isLight
                  ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                  : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
              }`}
            >
              PECHS
            </span>
          </div>
          {variant === 'full' && showSubtitle && (
            <span
              className={`text-[10px] font-semibold tracking-wide truncate ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              All Therapies Under One Roof
            </span>
          )}
        </div>
      )}
    </div>
  );
};
