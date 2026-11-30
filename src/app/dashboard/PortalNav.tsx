'use client';

import React from 'react';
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
}

function SectionToggle({
  label,
  open,
  onToggle,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full flex items-center justify-between px-3 py-2 mt-2 text-xs font-medium text-slate-500 hover:text-slate-300 cursor-pointer rounded-lg hover:bg-white/5"
    >
      <span>{label}</span>
      <IconChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  );
}

/** Navigasi mengikuti mockup: menu utama datar, data & admin dilipat. */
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
}: PortalNavProps) {
  const showAdminSection = canManage || canAccessBackup;
  const showDataSection =
    canSeeDataKebun || canSeeDataPerusahaan || canSeeMasterAktivitas || canSeeHakSementara;

  const handleSelect = (key: MenuKey) => {
    setActiveMenu(key);
    onNavigate?.();
  };

  return (
    <nav className="p-2 space-y-0.5 overflow-y-auto" aria-label="Menu utama">
      {canSeeHasilAnalisa && (
        <SimpleNavButton
          active={activeMenu === 'hasil_analisa'}
          onClick={() => handleSelect('hasil_analisa')}
          icon={<IconChartBar className="w-4 h-4" />}
          label="Dashboard"
        />
      )}
      <SimpleNavButton
        active={activeMenu === 'peta_monitoring'}
        onClick={() => handleSelect('peta_monitoring')}
        icon={<IconGlobeMap className="w-4 h-4" />}
        label="Monitoring"
      />
      {canSeeDataMakro && (
        <SimpleNavButton
          active={activeMenu === 'data_makro'}
          onClick={() => handleSelect('data_makro')}
          icon={<IconSettings className="w-4 h-4" />}
          label="Cuaca dan tanah"
        />
      )}
      <SimpleNavButton
        active={activeMenu === 'catatan_harian'}
        onClick={() => handleSelect('catatan_harian')}
        icon={<IconPencil className="w-4 h-4" />}
        label="Catatan lapangan"
      />

      {showDataSection && (
        <>
          <SectionToggle
            label="Pengelolaan data"
            open={dataMenuOpen}
            onToggle={() => setDataMenuOpen(!dataMenuOpen)}
          />

          {dataMenuOpen && (
            <div className="space-y-0.5 pb-1">
              {canSeeDataKebun && (
                <SimpleNavButton
                  active={activeMenu === 'data_kebun'}
                  onClick={() => handleSelect('data_kebun')}
                  icon={<IconLayers className="w-4 h-4" />}
                  label="Data kebun"
                />
              )}
              {canSeeDataPerusahaan && (
                <SimpleNavButton
                  active={activeMenu === 'data_perusahaan'}
                  onClick={() => handleSelect('data_perusahaan')}
                  icon={<IconBuilding className="w-4 h-4" />}
                  label="Daftar perusahaan"
                />
              )}
              {canSeeMasterAktivitas && (
                <SimpleNavButton
                  active={activeMenu === 'master_aktivitas'}
                  onClick={() => handleSelect('master_aktivitas')}
                  icon={<IconDatabase className="w-4 h-4" />}
                  label="Jenis pekerjaan"
                />
              )}
              {canSeeHakSementara && (
                <SimpleNavButton
                  active={activeMenu === 'hak_sementara'}
                  onClick={() => handleSelect('hak_sementara')}
                  icon={<IconShieldKey className="w-4 h-4" />}
                  label="Izin sementara"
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
          />
          {adminNavOpen && (
            <div className="space-y-0.5 pb-1">
              {canManage && (
                <>
                  <SimpleNavButton
                    active={activeMenu === 'manajemen_pengguna'}
                    onClick={() => handleSelect('manajemen_pengguna')}
                    icon={<IconUsers className="w-4 h-4" />}
                    label="Kelola pengguna"
                  />
                  <SimpleNavButton
                    active={activeMenu === 'create_account'}
                    onClick={() => handleSelect('create_account')}
                    icon={<IconUserPlus className="w-4 h-4" />}
                    label="Akun baru"
                  />
                  <SimpleNavButton
                    active={activeMenu === 'log_audit'}
                    onClick={() => handleSelect('log_audit')}
                    icon={<IconHistory className="w-4 h-4" />}
                    label="Riwayat aktivitas"
                  />
                </>
              )}
              {canAccessBackup && (
                <SimpleNavButton
                  active={activeMenu === 'backup_riwayat'}
                  onClick={() => handleSelect('backup_riwayat')}
                  icon={<IconSettings className="w-4 h-4" />}
                  label="Cadangan data"
                />
              )}
            </div>
          )}
        </>
      )}
    </nav>
  );
}