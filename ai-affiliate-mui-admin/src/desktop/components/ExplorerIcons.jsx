import React from "react";

export function SmallIcon({ kind }) {
  if (kind === "folder") {
    return (
      <svg width="18" height="16" viewBox="0 0 24 20" fill="none" style={{ flexShrink: 0 }}>
        <path d="M1 3.5C1 2.12 2.12 1 3.5 1H9L11.2 3.8H20.5C21.88 3.8 23 4.92 23 6.3V16.5C23 17.88 21.88 19 20.5 19H3.5C2.12 19 1 17.88 1 16.5V3.5Z" fill="#f5c542" />
        <path d="M1 6.5C1 5.67 1.67 5 2.5 5H21.5C22.33 5 23 5.67 23 6.5V16.5C23 17.88 21.88 19 20.5 19H3.5C2.12 19 1 17.88 1 16.5V6.5Z" fill="#ffd966" />
        <path d="M1 6.5C1 5.67 1.67 5 2.5 5H21.5C22.33 5 23 5.67 23 6.5V7.5H1V6.5Z" fill="#ffe599" />
      </svg>
    );
  }
  if (kind === "video") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <rect x="2" y="4" width="16" height="12" rx="2" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.2" />
        <path d="M8.5 7.5L13 10l-4.5 2.5V7.5z" fill="#7c3aed" />
      </svg>
    );
  }
  if (kind === "audio") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <rect x="2" y="3" width="16" height="14" rx="2.5" fill="#dcfce7" stroke="#16a34a" strokeWidth="1.2" />
        <path d="M8.5 13.5V7.5l5-1v6" stroke="#15803d" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="7.2" cy="13.5" r="1.4" fill="#16a34a" />
        <circle cx="12.2" cy="12.5" r="1.4" fill="#16a34a" />
      </svg>
    );
  }
  if (kind === "image") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <rect x="2" y="3" width="16" height="14" rx="2" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.2" />
        <circle cx="7" cy="7.5" r="1.6" fill="#0284c7" />
        <path d="M3 15l4.2-4.2 3 3 2.5-2.5L17 15" stroke="#0369a1" strokeWidth="1.3" fill="none" />
      </svg>
    );
  }
  if (kind === "settings") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <circle cx="10" cy="10" r="2.8" stroke="#64748b" strokeWidth="1.5" />
        <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" stroke="#64748b" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "app") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <rect x="2" y="2" width="16" height="16" rx="3" fill="#dbeafe" stroke="#2563eb" strokeWidth="1.2" />
        <path d="M6 12l2.5-3 2.5 2 3-4" stroke="#2563eb" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
      <rect x="3" y="2" width="14" height="16" rx="2" fill="#fff" stroke="#94a3b8" strokeWidth="1.3" />
      <path d="M6 7h8M6 10h8M6 13h5" stroke="#475569" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function LargeIcon({ kind }) {
  if (kind === "folder") {
    return (
      <svg width="66" height="54" viewBox="0 0 68 56" fill="none">
        <path d="M2 10C2 6.686 4.686 4 8 4H25L30.5 11H60C63.314 11 66 13.686 66 17V47C66 50.314 63.314 53 60 53H8C4.686 53 2 50.314 2 47V10Z" fill="#f3c13a" />
        <path d="M2 14.5C2 12.567 3.567 11 5.5 11H62.5C64.433 11 66 12.567 66 14.5V47C66 50.314 63.314 53 60 53H8C4.686 53 2 50.314 2 47V14.5Z" fill="#f7cf57" />
        <path d="M5 13H63V17H5V13Z" fill="#ffffff" fillOpacity="0.72" />
        <path d="M2 17.5C2 15.567 3.567 14 5.5 14H62.5C64.433 14 66 15.567 66 17.5V47C66 50.314 63.314 53 60 53H8C4.686 53 2 50.314 2 47V17.5Z" fill="#ffd966" />
      </svg>
    );
  }
  if (kind === "video") {
    return (
      <svg width="58" height="50" viewBox="0 0 56 48" fill="none">
        <rect x="3" y="6" width="50" height="36" rx="4" fill="#ede9fe" stroke="#7c3aed" strokeWidth="2" />
        <path d="M23 16l15 8-15 8V16z" fill="#7c3aed" />
      </svg>
    );
  }
  if (kind === "audio") {
    return (
      <svg width="58" height="50" viewBox="0 0 56 48" fill="none">
        <rect x="4" y="5" width="48" height="38" rx="6" fill="#dcfce7" stroke="#16a34a" strokeWidth="2" />
        <path d="M22 31V16l16-3v15" stroke="#15803d" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="19" cy="31" r="3.6" fill="#16a34a" />
        <circle cx="35" cy="28" r="3.6" fill="#16a34a" />
        <text x="28" y="40" textAnchor="middle" fill="#15803d" fontSize="8" fontWeight="700" fontFamily="sans-serif">MP3</text>
      </svg>
    );
  }
  if (kind === "image") {
    return (
      <svg width="58" height="50" viewBox="0 0 56 48" fill="none">
        <rect x="3" y="4" width="50" height="40" rx="4" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
        <circle cx="17" cy="16" r="4.5" fill="#0284c7" />
        <path d="M6 38l12-12 9 9 7-7 16 10" stroke="#0369a1" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }
  if (kind === "app" || kind === "settings") {
    return (
      <svg width="56" height="52" viewBox="0 0 56 52" fill="none">
        <rect x="4" y="4" width="48" height="44" rx="7" fill="#dbeafe" stroke="#2563eb" strokeWidth="2" />
        <path d="M14 33l8-10 7 6 11-13" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="52" height="54" viewBox="0 0 48 54" fill="none">
      <rect x="6" y="3" width="36" height="48" rx="4" fill="#ffffff" stroke="#94a3b8" strokeWidth="2" />
      <path d="M14 16h20M14 24h20M14 32h14" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
