'use client';

import React from 'react';
import { motion } from 'motion/react';
import { IconChevronDown } from '@/components/gis/GisIcons';
import { SimpleNavButton } from '@/components/portal/SimpleNavButton';
import {
  IconGlobeMap,
  IconChartBar,
  IconBuilding,
  IconUsers,
  IconUserPlus,
  IconShieldKey,
} from './dashboardHelpers';
import {
  IconPencil,
  IconSettings,
  IconLayers,
  IconDatabase,
  IconHistory,
} from '@/components/gis/GisIcons';
import type { MenuKey } from './dashboardHelpers';

interface PortalNavProps {
  activeMenu: MenuKey;
  setActiveMenu: (key: MenuKey) => void;
  canManage: boolean;
  canAccessBackup: boolean;
  pendingHakCount: number;
  dataMenuOpen: boolean;
  setDataMenuOpen: (open: boolean) => void;
  adminNavOpen: boolean;
  setAdminNavOpen: (open: boolean) => void;
  onNavigate?: () => void;
  canSeeHasilAnalisa?: boolean;
  canSeeDataMakro?: boolean;
  canSeeDataKebun?: boolean;
  canSeeDataPerusahaan?: boolean;
  canSeeMasterAktivitas?: boolean;
  canSeeHakSementara?: boolean;
  collapsed?: boolean;
}

function SectionToggle({
  label,
  open,
  onToggle,
  collapsed,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  collapsed: boolean;
}) {
  return (
    <div className="pt-2 pb-1">
      <div className="mx-2 h-px bg-white/10" aria-hidden="true" />
      <motion.button
        type="button"
        onClick={onToggle}
        initial={false}
        animate={{
          height: collapsed ? 0 : 32,
          opacity: collapsed ? 0 : 1,
          marginTop: collapsed ? 0 : 4,
        }}
        transition={{ type: 'spring', visualDuration: 0.9, bounce: 0.06 }}
        className={`w-full flex items-center justify-between px-2.5 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer rounded-lg hover:bg-white/5 overflow-hidden whitespace-nowrap ${
          collapsed ? 'pointer-events-none' : ''
        }`}
      >
        <span className="truncate">{label}</span>
        <IconChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`}
        />
      </motion.button>
    </div>
  );
}

/** Navigasi portal internal NusaGIS dengan transisi halus (smooth motion) */
export function PortalNav({
  activeMenu,
  setActiveMenu,
  canManage,
  canAccessBackup,
  pendingHakCount,
  dataMenuOpen,
  setDataMenuOpen,
  adminNavOpen,
  setAdminNavOpen,
  onNavigate,
  canSeeHasilAnalisa = true,
  canSeeDataMakro = true,
  canSeeDataKebun = true,
  canSeeDataPerusahaan = true,
  canSeeMasterAktivitas = true,
  canSeeHakSementara = true,
  collapsed = false,
}: PortalNavProps) {
  const showAdminSection = canManage || canAccessBackup;
  const showDataSection =
    canSeeDataKebun || canSeeDataPerusahaan || canSeeMasterAktivitas || canSeeHakSementara;

  const handleSelect = (key: MenuKey) => {
    setActiveMenu(key);
    onNavigate?.();
  };

  return (
    <nav className="p-1.5 space-y-0.5 overflow-y-auto overflow-x-hidden" aria-label="Menu utama">
      {canSeeHasilAnalisa && (
        <SimpleNavButton
          active={activeMenu === 'hasil_analisa'}
          onClick={() => handleSelect('hasil_analisa')}
          icon={<IconChartBar className="w-4 h-4" />}
          label="Dashboard"
          collapsed={collapsed}
        />
      )}
      <SimpleNavButton
        active={activeMenu === 'peta_monitoring'}
        onClick={() => handleSelect('peta_monitoring')}
        icon={<IconGlobeMap className="w-4 h-4" />}
        label="Monitoring"
        collapsed={collapsed}
      />
      {canSeeDataMakro && (
        <SimpleNavButton
          active={activeMenu === 'data_makro'}
          onClick={() => handleSelect('data_makro')}
          icon={<IconSettings className="w-4 h-4" />}
          label="Cuaca dan tanah"
          collapsed={collapsed}
        />
      )}
      <SimpleNavButton
        active={activeMenu === 'catatan_harian'}
        onClick={() => handleSelect('catatan_harian')}
        icon={<IconPencil className="w-4 h-4" />}
        label="Catatan lapangan"
        collapsed={collapsed}
      />

      {showDataSection && (
        <>
          <SectionToggle
            label="Pengelolaan data"
            open={dataMenuOpen}
            onToggle={() => setDataMenuOpen(!dataMenuOpen)}
            collapsed={collapsed}
          />

          {(collapsed || dataMenuOpen) && (
            <div className="space-y-0.5 pb-1">
              {canSeeDataKebun && (
                <SimpleNavButton
                  active={activeMenu === 'data_kebun'}
                  onClick={() => handleSelect('data_kebun')}
                  icon={<IconLayers className="w-4 h-4" />}
                  label="Data kebun"
                  collapsed={collapsed}
                />
              )}
              {canSeeDataPerusahaan && (
                <SimpleNavButton
                  active={activeMenu === 'data_perusahaan'}
                  onClick={() => handleSelect('data_perusahaan')}
                  icon={<IconBuilding className="w-4 h-4" />}
                  label="Daftar perusahaan"
                  collapsed={collapsed}
                />
              )}
              {canSeeMasterAktivitas && (
                <SimpleNavButton
                  active={activeMenu === 'master_aktivitas'}
                  onClick={() => handleSelect('master_aktivitas')}
                  icon={<IconDatabase className="w-4 h-4" />}
                  label="Jenis pekerjaan"
                  collapsed={collapsed}
                />
              )}
              {canSeeHakSementara && (
                <SimpleNavButton
                  active={activeMenu === 'hak_sementara'}
                  onClick={() => handleSelect('hak_sementara')}
                  icon={<IconShieldKey className="w-4 h-4" />}
                  label="Izin sementara"
                  collapsed={collapsed}
                  trailing={
                    pendingHakCount > 0 ? (
                      <span className="min-w-5 h-5 px-1 rounded-full bg-amber-500 text-bg-ground text-[10px] font-bold flex items-center justify-center">
                        {pendingHakCount}
                      </span>
                    ) : undefined
                  }
                />
              )}
            </div>
          )}
        </>
      )}

      {showAdminSection && (
        <>
          <SectionToggle
            label="Administrasi"
            open={adminNavOpen}
            onToggle={() => setAdminNavOpen(!adminNavOpen)}
            collapsed={collapsed}
          />

          {(collapsed || adminNavOpen) && (
            <div className="space-y-0.5 pb-1">
              {canManage && (
                <>
                  <SimpleNavButton
                    active={activeMenu === 'manajemen_pengguna'}
                    onClick={() => handleSelect('manajemen_pengguna')}
                    icon={<IconUsers className="w-4 h-4" />}
                    label="Kelola pengguna"
                    collapsed={collapsed}
                  />
                  <SimpleNavButton
                    active={activeMenu === 'create_account'}
                    onClick={() => handleSelect('create_account')}
                    icon={<IconUserPlus className="w-4 h-4" />}
                    label="Akun baru"
                    collapsed={collapsed}
                  />
                  <SimpleNavButton
                    active={activeMenu === 'log_audit'}
                    onClick={() => handleSelect('log_audit')}
                    icon={<IconHistory className="w-4 h-4" />}
                    label="Riwayat aktivitas"
                    collapsed={collapsed}
                  />
                </>
              )}
              {canAccessBackup && (
                <SimpleNavButton
                  active={activeMenu === 'backup_riwayat'}
                  onClick={() => handleSelect('backup_riwayat')}
                  icon={<IconSettings className="w-4 h-4" />}
                  label="Cadangan data"
                  collapsed={collapsed}
                />
              )}
            </div>
          )}
        </>
      )}
    </nav>
  );
}
