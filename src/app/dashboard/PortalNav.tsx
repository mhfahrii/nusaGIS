'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { IconChevronDown } from '@/components/gis/GisIcons';
import { SimpleNavButton } from '@/components/portal/SimpleNavButton';
import {
  IconGlobeMap,
  IconChartBar,
  IconBuilding,
  IconUsers,
  IconUserPlus,
  IconShieldKey,
  IconHeartPulse,
  IconSproutFlask,
  IconMaintenanceTools,
  IconCloudWeather,
  IconSoilThermometer,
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
  monitoringNavOpen: boolean;
  setMonitoringNavOpen: (open: boolean) => void;
  operasionalNavOpen: boolean;
  setOperasionalNavOpen: (open: boolean) => void;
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
  first = false,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  collapsed: boolean;
  first?: boolean;
}) {
  return (
    <div className={first ? 'pb-1' : 'pt-2 pb-1'}>
      {!first && <div className="mx-2 h-px bg-white/10" aria-hidden="true" />}
      <motion.button
        type="button"
        onClick={onToggle}
        initial={false}
        animate={{
          height: collapsed ? 0 : 30,
          opacity: collapsed ? 0 : 1,
          marginTop: collapsed ? 0 : first ? 0 : 4,
        }}
        transition={{ type: 'spring', visualDuration: 0.5, bounce: 0.05 }}
        className={`w-full flex items-center justify-between px-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer rounded-lg hover:bg-white/5 overflow-hidden whitespace-nowrap ${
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

/** Navigasi portal internal NusaGIS: Monitoring, Operasional, Pengelolaan Data, & Administrasi */
export function PortalNav({
  activeMenu,
  setActiveMenu,
  canManage,
  canAccessBackup,
  pendingHakCount,
  monitoringNavOpen,
  setMonitoringNavOpen,
  operasionalNavOpen,
  setOperasionalNavOpen,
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

  const isSubMonitoringActive =
    activeMenu === 'hasil_analisa' ||
    activeMenu === 'monitoring_kesehatan' ||
    activeMenu === 'monitoring_pupuk' ||
    activeMenu === 'monitoring_pemeliharaan' ||
    activeMenu === 'monitoring_iklim';

  const handleSelect = (key: MenuKey) => {
    setActiveMenu(key);
    onNavigate?.();
  };

  return (
    <nav className="p-1.5 space-y-0.5 overflow-y-auto overflow-x-hidden" aria-label="Menu utama">
      {/* 1. MENU UTAMA MONITORING & SUB-MENU TREE */}
      <div className="space-y-0.5 pt-1 pb-1">
        <div className="relative flex items-center">
          <SimpleNavButton
            active={activeMenu === 'peta_monitoring'}
            parentActive={isSubMonitoringActive}
            onClick={() => handleSelect('peta_monitoring')}
            icon={<IconGlobeMap className="w-4 h-4" />}
            label="Monitoring"
            collapsed={collapsed}
            trailing={
              canSeeHasilAnalisa && !collapsed ? (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMonitoringNavOpen(!monitoringNavOpen);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      setMonitoringNavOpen(!monitoringNavOpen);
                    }
                  }}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title={monitoringNavOpen ? 'Tutup sub-menu Monitoring' : 'Buka sub-menu Monitoring'}
                  aria-label={monitoringNavOpen ? 'Tutup sub-menu Monitoring' : 'Buka sub-menu Monitoring'}
                >
                  <IconChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${monitoringNavOpen ? 'rotate-180' : ''}`}
                  />
                </span>
              ) : undefined
            }
          />
        </div>

        {canSeeHasilAnalisa && (
          <AnimatePresence initial={false}>
            {(collapsed || monitoringNavOpen) && (
              <motion.div
                key="monitoring-sub-tree"
                initial={collapsed ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={collapsed ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className={
                  collapsed
                    ? 'space-y-0.5 overflow-hidden'
                    : 'ml-[19px] pl-2.5 mt-0.5 mb-1 border-l border-slate-700/80 space-y-0.5 overflow-hidden'
                }
              >
                {[
                  {
                    key: 'hasil_analisa' as MenuKey,
                    label: 'Produksi',
                    tooltip: 'Monitoring Produksi',
                    icon: <IconChartBar className="w-3.5 h-3.5" />,
                  },
                  {
                    key: 'monitoring_kesehatan' as MenuKey,
                    label: 'Kesehatan',
                    tooltip: 'Monitoring Kesehatan',
                    icon: <IconHeartPulse className="w-3.5 h-3.5" />,
                  },
                  {
                    key: 'monitoring_pupuk' as MenuKey,
                    label: 'Pupuk',
                    tooltip: 'Monitoring Pupuk',
                    icon: <IconSproutFlask className="w-3.5 h-3.5" />,
                  },
                  {
                    key: 'monitoring_pemeliharaan' as MenuKey,
                    label: 'Pemeliharaan',
                    tooltip: 'Monitoring Pemeliharaan',
                    icon: <IconMaintenanceTools className="w-3.5 h-3.5" />,
                  },
                  {
                    key: 'monitoring_iklim' as MenuKey,
                    label: 'Iklim',
                    tooltip: 'Monitoring Iklim',
                    icon: <IconCloudWeather className="w-3.5 h-3.5" />,
                  },
                ].map((sub) => {
                  const isSubActive = activeMenu === sub.key;
                  return (
                    <div key={sub.key} className="relative flex items-center">
                      {!collapsed && (
                        <span
                          aria-hidden="true"
                          className={`absolute -left-2.5 top-1/2 -translate-y-1/2 w-2 h-px transition-colors ${
                            isSubActive ? 'bg-emerald-400' : 'bg-slate-700/80'
                          }`}
                        />
                      )}
                      <SimpleNavButton
                        subItem
                        active={isSubActive}
                        onClick={() => handleSelect(sub.key)}
                        icon={sub.icon}
                        label={sub.label}
                        tooltip={sub.tooltip}
                        collapsed={collapsed}
                      />
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>

      {/* 2. GRUP OPERASIONAL (INPUTER) */}
      <SectionToggle
        label="Operasional"
        open={operasionalNavOpen}
        onToggle={() => setOperasionalNavOpen(!operasionalNavOpen)}
        collapsed={collapsed}
      />
      {(collapsed || operasionalNavOpen) && (
        <div className="space-y-0.5 pb-1">
          <SimpleNavButton
            active={activeMenu === 'catatan_harian'}
            onClick={() => handleSelect('catatan_harian')}
            icon={<IconPencil className="w-4 h-4" />}
            label="Catatan lapangan"
            collapsed={collapsed}
          />
          {canSeeDataMakro && (
            <SimpleNavButton
              active={activeMenu === 'data_makro'}
              onClick={() => handleSelect('data_makro')}
              icon={<IconSoilThermometer className="w-4 h-4" />}
              label="Cuaca dan tanah"
              collapsed={collapsed}
            />
          )}
        </div>
      )}

      {/* 3. GRUP PENGELOLAAN DATA */}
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

      {/* 4. GRUP ADMINISTRASI */}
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
