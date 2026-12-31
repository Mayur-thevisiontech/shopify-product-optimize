import React from 'react';

/**
 * Clean, self-contained inline studio product artwork so every product row
 * and image alt-tag gallery card displays sharp, realistic visual context
 * with zero broken external URLs.
 */
export function ProductArt({ variant = 'mug', angle = 0, label = '' }) {
  const palettes = {
    mug: { bg: angle === 1 ? '#ece7df' : angle === 2 ? '#e4ece8' : '#f3efe9', a: '#4f5d54', b: '#c9b79c', c: '#2f3a33' },
    shirt: { bg: angle === 1 ? '#e8ecef' : '#f2f0eb', a: '#5a6b7a', b: '#d5dde3', c: '#35434f' },
    tote: { bg: angle === 1 ? '#f0e6da' : '#f6f1eb', a: '#8c5a3c', b: '#cfa888', c: '#5f3b26' },
    candle: { bg: angle === 1 ? '#e7e4dc' : '#f3efe6', a: '#b08b5c', b: '#e3d1b8', c: '#4a3d2d' },
    keyboard: { bg: angle === 1 ? '#e2e5ea' : '#edf0f4', a: '#333942', b: '#8d99a6', c: '#008060' },
    serum: { bg: angle === 1 ? '#e6efeb' : '#f1f5f3', a: '#1e6e58', b: '#b8dbd0', c: '#114738' },
    bottle: { bg: angle === 1 ? '#e5eaee' : '#eef2f5', a: '#2e4e68', b: '#a5bdd1', c: '#1a3245' },
    backpack: { bg: angle === 1 ? '#eae6df' : '#f2efe9', a: '#474f48', b: '#a6967a', c: '#292e2a' },
    throw: { bg: angle === 1 ? '#ece3de' : '#f5efeb', a: '#a16b56', b: '#dfc5b8', c: '#6e4535' },
    headphones: { bg: angle === 1 ? '#e4e6ea' : '#eef0f3', a: '#272b30', b: '#737c87', c: '#525963' },
    planter: { bg: angle === 1 ? '#e8ede6' : '#f2f5f0', a: '#c26c4f', b: '#4c7a57', c: '#8f4730' },
    watch: { bg: angle === 1 ? '#e7e9ed' : '#f2f3f5', a: '#2b3038', b: '#b9935a', c: '#48505c' },
  };

  const p = palettes[variant] || palettes.mug;
  const shift = angle % 2 === 1 ? 3 : angle === 2 ? -3 : 0;

  return (
    <svg
      viewBox="0 0 120 120"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label || `${variant} product image`}
    >
      <rect width="120" height="120" fill={p.bg} />
      <ellipse cx="60" cy="94" rx="34" ry="7" fill="rgba(0,0,0,0.09)" />

      {variant === 'mug' && (
        <g transform={`translate(${shift},0)`}>
          <path d="M80 48h10a10 10 0 0 1 0 20H80" fill="none" stroke={p.a} strokeWidth="7" strokeLinecap="round" />
          <rect x="30" y="34" width="52" height="58" rx="10" fill={p.a} />
          <ellipse cx="56" cy="34" rx="26" ry="6" fill={p.b} />
          <ellipse cx="56" cy="34" rx="20" ry="3.5" fill={p.c} />
          <path d="M35 58c12 4 30 4 42 0v22a6 6 0 0 1-6 6H41a6 6 0 0 1-6-6V58z" fill={p.b} opacity="0.55" />
        </g>
      )}

      {variant === 'shirt' && (
        <g transform={`translate(${shift},0)`}>
          <path
            d="M44 26 24 38l8 18 10-5v41h36V51l10 5 8-18-20-12c-3 7-9 10-16 10s-13-3-16-10z"
            fill={p.a}
            stroke={p.c}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M44 26c4 8 10 11 16 11s12-3 16-11" fill="none" stroke={p.b} strokeWidth="3" />
          <line x1="60" y1="38" x2="60" y2="90" stroke={p.b} strokeWidth="1.5" strokeDasharray="3 4" />
        </g>
      )}

      {variant === 'tote' && (
        <g transform={`translate(${shift},0)`}>
          <path d="M42 46V31a18 18 0 0 1 36 0v15" fill="none" stroke={p.c} strokeWidth="5" strokeLinecap="round" />
          <path d="M26 44h68l-6 48a5 5 0 0 1-5 4H37a5 5 0 0 1-5-4l-6-48z" fill={p.a} />
          <rect x="44" y="60" width="32" height="20" rx="3" fill={p.b} opacity="0.5" />
          <line x1="28" y1="50" x2="92" y2="50" stroke={p.b} strokeWidth="2" opacity="0.65" />
        </g>
      )}

      {variant === 'candle' && (
        <g transform={`translate(${shift},0)`}>
          <rect x="34" y="42" width="52" height="50" rx="5" fill={p.a} />
          <ellipse cx="60" cy="42" rx="26" ry="5" fill={p.b} />
          <line x1="60" y1="35" x2="60" y2="42" stroke={p.c} strokeWidth="2.5" />
          <path d="M60 19c6 7 7 13 0 17-7-4-6-10 0-17z" fill="#e9a03b" />
          <rect x="42" y="56" width="36" height="22" rx="2" fill="#f7f4ee" />
          <line x1="48" y1="64" x2="72" y2="64" stroke={p.c} strokeWidth="2" opacity="0.7" />
          <line x1="51" y1="70" x2="69" y2="70" stroke={p.c} strokeWidth="1.5" opacity="0.45" />
        </g>
      )}

      {variant === 'keyboard' && (
        <g transform={`translate(${shift},0)`}>
          <rect x="14" y="42" width="92" height="44" rx="7" fill={p.a} />
          <rect x="20" y="48" width="80" height="32" rx="4" fill="#23282f" />
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={`r1-${i}`} x={24 + i * 9.5} y="52" width="7.5" height="6" rx="1.5" fill={i === 7 ? p.c : p.b} />
          ))}
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={`r2-${i}`} x={24 + i * 9.5} y="60.5" width="7.5" height="6" rx="1.5" fill={i === 0 ? p.c : '#d7dde3'} />
          ))}
          <rect x="24" y="69" width="12" height="6" rx="1.5" fill={p.b} />
          <rect x="38" y="69" width="34" height="6" rx="1.5" fill="#d7dde3" />
          <rect x="74" y="69" width="22" height="6" rx="1.5" fill={p.b} />
        </g>
      )}

      {variant === 'serum' && (
        <g transform={`translate(${shift},0)`}>
          <rect x="52" y="18" width="16" height="14" rx="4" fill={p.c} />
          <rect x="46" y="31" width="28" height="9" rx="2" fill="#e5e8e6" />
          <rect x="38" y="40" width="44" height="52" rx="9" fill={p.a} />
          <rect x="44" y="54" width="32" height="28" rx="2" fill="#ffffff" opacity="0.92" />
          <line x1="50" y1="64" x2="70" y2="64" stroke={p.c} strokeWidth="2.5" />
          <line x1="53" y1="71" x2="67" y2="71" stroke={p.a} strokeWidth="1.5" opacity="0.7" />
        </g>
      )}

      {variant === 'bottle' && (
        <g transform={`translate(${shift},0)`}>
          <rect x="50" y="20" width="20" height="10" rx="3" fill={p.c} />
          <path d="M48 30h24l4 14v44a6 6 0 0 1-6 6H50a6 6 0 0 1-6-6V44l4-14z" fill={p.a} />
          <rect x="44" y="54" width="32" height="22" fill={p.b} opacity="0.35" />
          <path d="M51 30v-6" stroke={p.c} strokeWidth="2" />
        </g>
      )}

      {variant === 'backpack' && (
        <g transform={`translate(${shift},0)`}>
          <path d="M49 28v-5a11 11 0 0 1 22 0v5" fill="none" stroke={p.c} strokeWidth="4" />
          <rect x="29" y="28" width="62" height="64" rx="18" fill={p.a} />
          <path d="M29 48c0-11 10-20 22-20h18c12 0 22 9 22 20v6H29v-6z" fill={p.c} />
          <rect x="41" y="62" width="38" height="22" rx="6" fill={p.b} opacity="0.55" />
          <line x1="45" y1="68" x2="75" y2="68" stroke={p.c} strokeWidth="2" />
        </g>
      )}

      {variant === 'throw' && (
        <g transform={`translate(${shift},0)`}>
          <rect x="24" y="34" width="72" height="20" rx="6" fill={p.a} />
          <rect x="24" y="50" width="72" height="20" rx="6" fill={p.b} />
          <rect x="24" y="66" width="72" height="20" rx="6" fill={p.a} />
          <path d="M26 86v7M36 86v7M46 86v7M74 86v7M84 86v7M94 86v7" stroke={p.c} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {variant === 'headphones' && (
        <g transform={`translate(${shift},0)`}>
          <path d="M28 66V54a32 32 0 0 1 64 0v12" fill="none" stroke={p.a} strokeWidth="8" strokeLinecap="round" />
          <rect x="21" y="58" width="16" height="30" rx="8" fill={p.c} />
          <rect x="83" y="58" width="16" height="30" rx="8" fill={p.c} />
          <rect x="29" y="62" width="6" height="22" rx="3" fill={p.b} />
          <rect x="85" y="62" width="6" height="22" rx="3" fill={p.b} />
        </g>
      )}

      {variant === 'planter' && (
        <g transform={`translate(${shift},0)`}>
          <path d="M60 54c-18-4-24-22-12-30 10 4 14 16 12 30z" fill={p.b} />
          <path d="M60 54c18-6 26-20 14-32-12 6-16 18-14 32z" fill="#3a6345" />
          <path d="M34 52h52l-6 36a5 5 0 0 1-5 4H45a5 5 0 0 1-5-4l-6-36z" fill={p.a} />
          <rect x="31" y="48" width="58" height="9" rx="3" fill={p.c} />
        </g>
      )}

      {variant === 'watch' && (
        <g transform={`translate(${shift},0)`}>
          <rect x="49" y="18" width="22" height="24" rx="4" fill={p.c} />
          <rect x="49" y="78" width="22" height="24" rx="4" fill={p.c} />
          <circle cx="60" cy="60" r="26" fill={p.b} />
          <circle cx="60" cy="60" r="21" fill="#fdfcfa" />
          <line x1="60" y1="60" x2="60" y2="45" stroke={p.a} strokeWidth="3" strokeLinecap="round" />
          <line x1="60" y1="60" x2="71" y2="64" stroke={p.a} strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="60" cy="60" r="2.5" fill={p.c} />
        </g>
      )}
    </svg>
  );
}
