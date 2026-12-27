import React from 'react';

export function BrandMark({
  subtitle,
  compact = false,
}: {
  subtitle?: string;
  compact?: boolean;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2.5">
      {/* Minimal geometric three-stumps emblem — recognizable, flat, no gradients */}
      <svg
        viewBox="0 0 28 28"
        className={`${compact ? 'h-6 w-6' : 'h-7 w-7'} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="0.75"
          y="0.75"
          width="26.5"
          height="26.5"
          rx="5"
          fill="#19283A"
          stroke="#304052"
          strokeWidth="1.5"
        />
        <rect x="7" y="9" width="2.6" height="12.5" rx="0.8" fill="#F3F0E8" />
        <rect x="12.7" y="7" width="2.6" height="14.5" rx="0.8" fill="#267653" />
        <rect x="18.4" y="9" width="2.6" height="12.5" rx="0.8" fill="#F3F0E8" />
        <rect x="6.5" y="5.5" width="5.6" height="1.8" rx="0.6" fill="#E5B95C" />
        <rect x="15.9" y="5.5" width="5.6" height="1.8" rx="0.6" fill="#E5B95C" />
      </svg>
      <span className="min-w-0">
        <span className="flex items-center gap-1 leading-none">
          <span
            className={`${
              compact ? 'text-[15px]' : 'text-[17px]'
            } font-bold tracking-[-0.025em] text-[#F3F0E8]`}
          >
            Krik<span className="font-medium text-[#91B7A0]">buzz</span>
          </span>
          <span
            className="inline-block h-1.5 w-1.5 rounded-full bg-[#E5B95C]"
            aria-hidden="true"
          />
        </span>
        {subtitle && (
          <span className="mt-1 block truncate text-[10px] font-medium uppercase tracking-[0.14em] text-[#A5B0BD]">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
