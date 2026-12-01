'use client';

import React from 'react';
import { motion } from 'motion/react';

const NAV_LABEL_SPRING = {
  type: 'spring' as const,
  visualDuration: 0.8,
  bounce: 0.9,
};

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
    <motion.button
      type="button"
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={label}
      whileHover={collapsed ? undefined : { x: 2 }}
      transition={{ duration: 0.2 }}
      className={`group/btn w-full h-9 flex items-center rounded-lg text-sm font-medium transition-colors duration-200 cursor-pointer border-l-[3px] px-1.5 ${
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

      <motion.span
        initial={false}
        animate={{
          opacity: collapsed ? 0 : 1,
          x: collapsed ? -10 : 0,
          width: collapsed ? 0 : 'auto',
          marginLeft: collapsed ? 0 : 10,
        }}
        transition={NAV_LABEL_SPRING}
        className={`min-w-0 overflow-hidden whitespace-nowrap text-left text-[13.5px] font-semibold leading-snug tracking-normal ${
          collapsed ? 'pointer-events-none' : 'flex-1'
        }`}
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
