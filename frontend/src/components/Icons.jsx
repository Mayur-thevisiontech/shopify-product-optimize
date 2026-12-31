import React from 'react';

const baseProps = (size = 16) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
});

export function IconBrand({ size = 16 }) {
  return (
    <svg {...baseProps(size)} strokeWidth={2}>
      <path d="M4 19 10 5l4 8 3-4 3 10Z" />
      <path d="M2 19h20" />
    </svg>
  );
}

export function IconSearch({ size = 15 }) {
  return (
    <svg {...baseProps(size)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function IconX({ size = 15 }) {
  return (
    <svg {...baseProps(size)}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function IconCheckCircle({ size = 13 }) {
  return (
    <svg {...baseProps(size)} strokeWidth={2}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.4 2.4 4.6-5.2" />
    </svg>
  );
}

export function IconAlertTriangle({ size = 13 }) {
  return (
    <svg {...baseProps(size)} strokeWidth={2}>
      <path d="M10.3 3.9 2.3 17.7A2 2 0 0 0 4 20.7h16a2 2 0 0 0 1.7-3l-8-13.8a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9.5v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

export function IconXCircle({ size = 13 }) {
  return (
    <svg {...baseProps(size)} strokeWidth={2}>
      <circle cx="12" cy="12" r="9" />
      <path d="m9.2 9.2 5.6 5.6" />
      <path d="m14.8 9.2-5.6 5.6" />
    </svg>
  );
}

export function IconRefresh({ size = 14, className = '' }) {
  return (
    <svg {...baseProps(size)} className={className}>
      <path d="M21 12a9 9 0 1 1-2.6-6.4L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}

export function IconDownload({ size = 14 }) {
  return (
    <svg {...baseProps(size)}>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 19h14" />
    </svg>
  );
}

export function IconChevronRight({ size = 14 }) {
  return (
    <svg {...baseProps(size)}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export function IconChevronLeft({ size = 14 }) {
  return (
    <svg {...baseProps(size)}>
      <path d="m15 6-6 6 6 6" />
    </svg>
  );
}

export function IconSort({ size = 12, direction = null }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 3 4.8 6.5h6.4L8 3Z"
        fill={direction === 'asc' ? 'currentColor' : '#b8bcc0'}
      />
      <path
        d="M8 13l3.2-3.5H4.8L8 13Z"
        fill={direction === 'desc' ? 'currentColor' : '#b8bcc0'}
      />
    </svg>
  );
}

export function IconImage({ size = 15 }) {
  return (
    <svg {...baseProps(size)}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="8.5" cy="9" r="1.5" />
      <path d="m21 15-4.6-4.6a1.5 1.5 0 0 0-2.1 0L6 18.7" />
    </svg>
  );
}

export function IconType({ size = 15 }) {
  return (
    <svg {...baseProps(size)}>
      <path d="M4 7V5h16v2" />
      <path d="M12 5v14" />
      <path d="M9 19h6" />
    </svg>
  );
}

export function IconFileText({ size = 15 }) {
  return (
    <svg {...baseProps(size)}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6" />
      <path d="M9 17h4" />
    </svg>
  );
}

export function IconCopy({ size = 13 }) {
  return (
    <svg {...baseProps(size)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function IconInfo({ size = 15 }) {
  return (
    <svg {...baseProps(size)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function IconRotateCcw({ size = 13 }) {
  return (
    <svg {...baseProps(size)}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}
