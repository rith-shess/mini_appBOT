import React from 'react';

export const ScannerGunIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Scanner Head */}
    <path
      d="M17 20 C17 12 28 8 41 10 L53 12 C55 12.5 56 14.5 55.2 17 L50.5 31 C49.5 33.5 47 34.5 44 34 L22 30 C18.5 29 17 25 17 20 Z"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Top Oval Button & Contour */}
    <ellipse cx="34.5" cy="14" rx="7" ry="2.6" stroke="currentColor" strokeWidth="2.6" />
    <path
      d="M21 23 L43 26.5 L49 14"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Front Scanner Window */}
    <path
      d="M46 31.5 L50.5 17.5"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    {/* Handle */}
    <path
      d="M20 29.5 L10 50.5 C9 53 10.5 55.5 13.5 56.5 L17.5 57.5 C20 58 22 56.5 22.8 54 L31.5 32"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Trigger */}
    <path
      d="M31.5 32 C34.5 33.5 34.5 39 30 41 L27 40.5"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Handle Detail Line */}
    <path
      d="M15 47 L22 33"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);
