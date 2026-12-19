import React from 'react';

export const ScannerGunIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Handle */}
    <path
      d="M31 32 L36 53 C36.8 56.2 40 58 43.5 57.2 C47 56.4 49 53.2 48.2 49.8 L43.5 29 Z"
      fill="#334155"
      stroke="#0f172a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {/* Trigger */}
    <path
      d="M29.5 31.5 C27 33 26.8 37.5 29.5 39.5 L33.5 38.5 L32 31.5 Z"
      fill="#f59e0b"
      stroke="#0f172a"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    {/* Scanner Head */}
    <path
      d="M10 18 C8.5 19.5 8 22 9 25 L11.5 31 C12.5 33.5 15 35 18 34.5 L47 28 C51 27 53.5 23 52.5 19 L51 13.5 C50 9.5 46 7.5 42 8.5 L15 15 C12.5 15.6 11 16.8 10 18 Z"
      fill="#475569"
      stroke="#0f172a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {/* Front Lens */}
    <rect
      x="11"
      y="18.5"
      width="8"
      height="11.5"
      rx="3"
      transform="rotate(-12 11 18.5)"
      fill="#1e293b"
      stroke="#0f172a"
      strokeWidth="2"
    />
    {/* Top Blue Screen */}
    <path
      d="M23 14.5 L39 11 L43 16.5 L27 20 Z"
      fill="#38bdf8"
      stroke="#0f172a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);
