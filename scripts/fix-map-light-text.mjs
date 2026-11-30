import fs from 'fs';

const files = [
  'src/components/gis/monitoring/MonitoringRightPanel.tsx',
  'src/components/gis/monitoring/MonitoringSidebar.tsx',
];

const pairs = [
  ['text-[#8B9BB4]', 'text-[var(--map-text-muted)]'],
  ['text-[#F0F6FC]', 'text-[var(--map-text)]'],
  ['hover:text-[#F0F6FC]', 'hover:text-[var(--map-text)]'],
  ['text-[#E2E8F0]', 'text-slate-800'],
  ['hover:bg-[#19233A]', 'hover:bg-slate-100'],
  ['hover:bg-[#1E2942]', 'hover:bg-slate-100'],
  ['bg-[#0F241F]', 'bg-emerald-50'],
  ['from-[#0F241F]', 'from-emerald-50'],
  ['to-[#12192B]', 'to-white'],
  ['border-[#10B981]/40', 'border-emerald-200'],
  ['border-[#10B981]/30', 'border-emerald-200'],
  ['hover:text-white', 'hover:text-[var(--map-text)]'],
  ['font-black text-white font-mono', 'font-black text-[var(--map-text)] font-mono'],
  ['font-extrabold text-white', 'font-extrabold text-[var(--map-text)]'],
  ['font-bold text-white', 'font-bold text-[var(--map-text)]'],
  ['tabular-nums text-white', 'tabular-nums text-[var(--map-text)]'],
  ['text-xs text-white', 'text-xs text-[var(--map-text)]'],
  ["accent || '#F0F6FC'", "accent || '#0f172a'"],
];

for (const rel of files) {
  const p = rel;
  let s = fs.readFileSync(p, 'utf8');
  for (const [a, b] of pairs) s = s.split(a).join(b);
  // Keep white text on solid emerald buttons
  s = s.replace(
    /bg-emerald-600 hover:bg-emerald-500 text-\[var\(--map-text\)\]/g,
    'bg-emerald-600 hover:bg-emerald-500 text-white'
  );
  s = s.replace(
    /rounded text-\[9\.5px\] font-extrabold text-\[var\(--map-text\)\]/g,
    'rounded text-[9.5px] font-extrabold text-white'
  );
  fs.writeFileSync(p, s);
  console.log('fixed', rel);
}