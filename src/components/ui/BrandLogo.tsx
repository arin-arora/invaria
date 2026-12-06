import React from 'react';

interface BrandLogoProps {
  collapsed?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ collapsed = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0F2942] text-white">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2.5L4.5 5.8V11.6C4.5 16.4 7.7 20.8 12 22C16.3 20.8 19.5 16.4 19.5 11.6V5.8L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M9 12.2L11 14.2L15.2 9.8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="text-[14px] font-semibold tracking-wide text-slate-900">
            INVARIA
          </span>
          <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-slate-500">
            Compliance &amp; Audit
          </span>
        </div>
      )}
    </div>
  );
};
