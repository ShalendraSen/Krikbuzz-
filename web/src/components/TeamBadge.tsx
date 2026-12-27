import React from 'react';

const TEAM_COLORS: Record<string, { bg: string; text: string }> = {
  MI: { bg: '#20518C', text: '#F3F0E8' },
  RCB: { bg: '#9F3434', text: '#F3F0E8' },
  CSK: { bg: '#C69C2E', text: '#101C2C' },
  KKR: { bg: '#51377A', text: '#F3F0E8' },
  SRH: { bg: '#B95424', text: '#F3F0E8' },
  DC: { bg: '#285999', text: '#F3F0E8' },
  PBKS: { bg: '#992F38', text: '#F3F0E8' },
  RR: { bg: '#A8386D', text: '#F3F0E8' },
  GT: { bg: '#243447', text: '#E5B95C' },
  LSG: { bg: '#1D6B8A', text: '#F3F0E8' },
  IND: { bg: '#245FA5', text: '#F3F0E8' },
  SL: { bg: '#244A86', text: '#E5B95C' },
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
      ? 'h-6 w-6 text-[9px] rounded'
      : size === 'lg'
      ? 'h-10 w-10 text-xs rounded-md'
      : 'h-8 w-8 text-[10px] rounded';

  if (flagCode) {
    const flagDims =
      size === 'sm' ? 'h-4 w-6 rounded-[2px]' : size === 'lg' ? 'h-7 w-10 rounded-[3px]' : 'h-5 w-7 rounded-[2px]';
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#304052] ${flagDims}`}
        aria-hidden="true"
      >
        <span className={`fi fi-${flagCode.toLowerCase()} h-full w-full bg-cover`} />
      </span>
    );
  }

  const key = shortName.toUpperCase();
  const palette = TEAM_COLORS[key] ?? {
    bg: primaryColor || '#223247',
    text: '#F3F0E8',
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-white/10 font-semibold tracking-wider ${dims}`}
      style={{ backgroundColor: palette.bg, color: palette.text }}
      aria-hidden="true"
    >
      {shortName.slice(0, 4)}
    </span>
  );
}
