import React from 'react';
import { PortalTheme } from '../types';

interface DeployedByBadgeProps {
  theme?: PortalTheme;
  deployedBy?: string;
  label?: string;
  className?: string;
  compact?: boolean;
}

export const DeployedByBadge: React.FC<DeployedByBadgeProps> = ({
  theme = 'executive',
  deployedBy = 'Zohaib',
  label = 'Deployed by',
  className = '',
  compact = false,
}) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';

  return (
    <div
      className={`inline-flex items-center gap-1.5 text-[11px] select-none ${
        compact ? 'px-2 py-0.5 rounded-md' : 'px-3 py-1 rounded-full'
      } border ${
        isLight
          ? 'bg-slate-100/90 text-slate-600 border-slate-200'
          : 'bg-slate-900/70 text-slate-300 border-white/10'
      } ${className}`}
    >
      <span className="opacity-75">{label}</span>
      <span
        className={`font-bold tracking-wide ${
          isLight ? 'text-slate-900' : 'text-cyan-300'
        }`}
      >
        {deployedBy}
      </span>
    </div>
  );
};
