import React, { useEffect, useState } from 'react';
import { TherapyHubLogo } from './TherapyHubLogo';

interface StaffCardAvatarProps {
  name: string;
  photoUrl?: string;
}

export const StaffCardAvatar: React.FC<StaffCardAvatarProps> = ({ name, photoUrl }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoUrl, name]);

  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'TH';

  if (photoUrl && !failed) {
    return (
      <div className="w-24 sm:w-28 h-18 sm:h-20 rounded-2xl overflow-hidden border border-slate-700/80 bg-slate-900 flex items-center justify-center shrink-0">
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover block"
        />
      </div>
    );
  }

  return (
    <div className="w-24 sm:w-28 h-18 sm:h-20 rounded-2xl border border-cyan-500/30 bg-slate-900/90 flex flex-col items-center justify-center px-2 shrink-0">
      <TherapyHubLogo variant="icon" size="sm" showSubtitle={false} />
      <span className="text-[10px] font-bold text-cyan-300 mt-1 truncate max-w-full">
        {initials}
      </span>
    </div>
  );
};
