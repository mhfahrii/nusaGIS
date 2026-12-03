'use client';

import React from 'react';
import { motion } from 'motion/react';

const NAV_LABEL_SPRING = {
  type: 'spring' as const,
  visualDuration: 0.8,
  bounce: 0.7,
};

interface SimpleNavButtonProps {
  active: boolean;
  parentActive?: boolean;
  subItem?: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  tooltip?: string;
  trailing?: React.ReactNode;
  collapsed?: boolean;
}

export function SimpleNavButton({
  active,
  parentActive = false,
  subItem = false,
  onClick,
  icon,
  label,
  tooltip,
  trailing,
  collapsed = false,
}: SimpleNavButtonProps) {
  const isSubExpanded = subItem && !collapsed;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      title={collapsed ? tooltip || label : undefined}
      aria-label={tooltip || label}
      whileHover={collapsed ? undefined : { x: 2 }}
      transition={{ duration: 0.2 }}
      className={`group/btn w-full flex items-center rounded-lg transition-colors duration-200 cursor-pointer ${
        isSubExpanded
          ? `h-8 px-2 text-xs border-l-2 ${
              active
                ? 'bg-emerald-500/15 text-emerald-200 border-l-emerald-400 font-semibold'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05] border-l-transparent font-medium'
            }`
          : `h-9 px-1.5 text-sm font-medium border-l-[3px] ${
              active
                ? 'bg-emerald-500/18 text-white border-l-emerald-400 shadow-xs'
                : parentActive
                ? 'bg-emerald-500/[0.07] text-emerald-200 border-l-emerald-500/50 hover:bg-emerald-500/12'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/6 border-l-transparent'
            }`
      }`}
    >
      <span
        className={`${
          isSubExpanded ? 'w-5 h-5' : 'w-7 h-7'
        } flex items-center justify-center shrink-0 transition-colors duration-200 ${
          active
            ? 'text-emerald-400'
            : parentActive
            ? 'text-emerald-400/80'
            : 'text-slate-400 group-hover/btn:text-slate-200'
        }`}
      >
        {icon}
      </span>

      <motion.span
        initial={false}
        animate={{
          opacity: collapsed ? 0 : 1,
          x: collapsed ? -10 : 0,
          width: collapsed ? 0 : 'auto',
          marginLeft: collapsed ? 0 : isSubExpanded ? 8 : 10,
        }}
        transition={NAV_LABEL_SPRING}
        className={`min-w-0 overflow-hidden whitespace-nowrap text-left leading-snug tracking-normal ${
          isSubExpanded ? 'text-[12.5px]' : 'text-[13.5px] font-semibold'
        } ${collapsed ? 'pointer-events-none' : 'flex-1'}`}
      >
        {label}
      </motion.span>

      {trailing && (
        <motion.span
          initial={false}
          animate={{
            opacity: collapsed ? 0 : 1,
            scale: collapsed ? 0.75 : 1,
            width: collapsed ? 0 : 'auto',
          }}
          transition={NAV_LABEL_SPRING}
          className={`overflow-hidden shrink-0 ${collapsed ? 'pointer-events-none' : 'ml-auto'}`}
        >
          {trailing}
        </motion.span>
      )}
    </motion.button>
  );
}
