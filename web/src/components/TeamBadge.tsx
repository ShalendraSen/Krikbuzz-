import React from 'react';

const TEAM_COLORS: Record<string, { bg: string; text: string }> = {
  MI: { bg: '#004BA0', text: '#FFFFFF' },
  RCB: { bg: '#DC2626', text: '#FFFFFF' },
  CSK: { bg: '#EAB308', text: '#081426' },
  KKR: { bg: '#6D28D9', text: '#FFFFFF' },
  SRH: { bg: '#EA580C', text: '#FFFFFF' },
  DC: { bg: '#2563EB', text: '#FFFFFF' },
  PBKS: { bg: '#B91C1C', text: '#FFFFFF' },
  RR: { bg: '#DB2777', text: '#FFFFFF' },
  GT: { bg: '#0F172A', text: '#FACC15' },
  LSG: { bg: '#0284C7', text: '#FFFFFF' },
  IND: { bg: '#1264F5', text: '#FFFFFF' },
  SL: { bg: '#1D4ED8', text: '#FACC15' },
};

export function TeamBadge({
  shortName,
  flagCode,
  primaryColor,
  size = 'md',
}: {
  shortName: string;
  flagCode?: string | null;
  primaryColor?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'sm'
      ? 'h-6 w-6 text-[9px] rounded-md'
      : size === 'lg'
      ? 'h-10 w-10 text-xs rounded-xl'
      : 'h-8 w-8 text-[10px] rounded-lg';

  if (flagCode) {
    const flagDims =
      size === 'sm' ? 'h-4 w-6 rounded-sm' : size === 'lg' ? 'h-7 w-10 rounded' : 'h-5 w-7 rounded-sm';
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden shadow-sm ring-1 ring-white/20 ${flagDims}`}
        aria-hidden="true"
      >
        <span className={`fi fi-${flagCode.toLowerCase()} h-full w-full bg-cover`} />
      </span>
    );
  }

  const palette = TEAM_COLORS[shortName.toUpperCase()] ?? {
    bg: primaryColor || '#1264F5',
    text: '#FFFFFF',
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center font-extrabold tracking-tight shadow-sm ring-1 ring-black/15 ${dims}`}
      style={{ backgroundColor: primaryColor || palette.bg, color: palette.text }}
      aria-hidden="true"
    >
      {shortName.slice(0, 4)}
    </span>
  );
}
