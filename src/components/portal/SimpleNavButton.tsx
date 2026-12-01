'use client';

import React from 'react';

interface SimpleNavButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  trailing?: React.ReactNode;
  collapsed?: boolean;
}

export function SimpleNavButton({
  active,
  onClick,
  icon,
  label,
  trailing,
  collapsed = false,
}: SimpleNavButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={label}
      className={`group/btn w-full h-10 flex items-center rounded-lg text-sm font-medium transition-colors duration-200 cursor-pointer border-l-[3px] px-2 ${
        active
          ? 'bg-emerald-500/18 text-white border-l-emerald-400 shadow-xs'
          : 'text-slate-400 hover:text-slate-100 hover:bg-white/6 border-l-transparent'
      }`}
    >
      <span
        className={`w-7 h-7 flex items-center justify-center shrink-0 transition-colors duration-200 ${
          active ? 'text-emerald-400' : 'text-slate-400 group-hover/btn:text-slate-200'
        }`}
      >
        {icon}
      </span>

      <span
        className={`min-w-0 overflow-hidden whitespace-nowrap text-left text-[13.5px] font-semibold leading-snug tracking-normal transition-all duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
          collapsed
            ? 'max-w-0 opacity-0 -translate-x-2 pointer-events-none'
            : 'max-w-[160px] opacity-100 translate-x-0 ml-2.5 flex-1'
        }`}
      >
        {label}
      </span>

      {trailing && (
        <span
          className={`overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] shrink-0 ${
            collapsed
              ? 'max-w-0 opacity-0 scale-75 pointer-events-none'
              : 'max-w-[40px] opacity-100 scale-100 ml-auto'
          }`}
        >
          {trailing}
        </span>
      )}
    </button>
  );
}
