'use client';

import React from 'react';

interface SimpleNavButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  trailing?: React.ReactNode;
}

export function SimpleNavButton({
  active,
  onClick,
  icon,
  label,
  trailing,
}: SimpleNavButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer border-l-[3px] ${
        active
          ? 'bg-emerald-600/20 text-white border-l-emerald-400'
          : 'text-slate-400 hover:text-slate-100 hover:bg-white/5 border-l-transparent'
      }`}
    >
      <span className={`shrink-0 ${active ? 'text-emerald-400' : 'text-slate-500'}`}>{icon}</span>
      <span className="flex-1 text-left leading-snug">{label}</span>
      {trailing}
    </button>
  );
}