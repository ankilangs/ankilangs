import type { ReactNode } from "react";

/** Our own drawings, so that a concept is a thing and not one more word. */
const Picture = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <svg
    className="conceptpicture"
    viewBox="0 0 120 80"
    role="img"
    aria-label={label}
  >
    <title>{label}</title>
    <rect width="120" height="80" fill="#d8eef7" />
    {children}
  </svg>
);

export const BankPicture = ({ label }: { label: string }) => (
  <Picture label={label}>
    <rect y="68" width="120" height="12" fill="#b9c4c9" />
    <path d="M60 8 104 30H16z" fill="#e9dcc0" stroke="#8a7650" />
    <circle cx="60" cy="22" r="6.5" fill="#f2c230" stroke="#9a7510" />
    <path d="M60 18.5v7M58 20.5h4M58 23.5h4" stroke="#9a7510" />
    <path
      d="M20 30h80v6H20zM16 62h88v6H16zM25 36h9v26h-9zM43 36h9v26h-9zM68 36h9v26h-9zM86 36h9v26h-9z"
      fill="#f7efdc"
      stroke="#8a7650"
    />
    <path d="M55 44h10v18H55z" fill="#7a5230" />
  </Picture>
);

export const RiverPicture = ({ label }: { label: string }) => (
  <Picture label={label}>
    <rect y="30" width="120" height="50" fill="#a8d08a" />
    <path d="M70 30c-8 14 14 20-4 34-6 5-10 10-12 16h66V30z" fill="#4a9fd0" />
    <path
      d="M70 30c-8 14 14 20-4 34-6 5-10 10-12 16h-9c2-7 6-12 12-17 16-13-4-19 6-33z"
      fill="#e3cd92"
    />
    <path
      d="M84 42q5-3 10 0t10 0M80 56q5-3 10 0t10 0M74 70q5-3 10 0t10 0"
      fill="none"
      stroke="#d8eef7"
      strokeWidth="2"
    />
    <path d="M22 34h5v20h-5z" fill="#7a5230" />
    <circle cx="24.5" cy="26" r="13" fill="#4f8f45" />
    <path d="M46 50v-9M50 50v-12M54 50v-8" stroke="#4f8f45" strokeWidth="2" />
  </Picture>
);

export const BenchPicture = ({ label }: { label: string }) => (
  <Picture label={label}>
    <rect y="56" width="120" height="24" fill="#a8d08a" />
    <path
      d="M30 24v46M90 24v46M38 52v14M82 52v14"
      stroke="#4b5a60"
      strokeWidth="4"
    />
    <path
      d="M20 24h80v7H20zM20 35h80v7H20zM16 48h88v7H16z"
      fill="#b87a42"
      stroke="#7a5230"
    />
  </Picture>
);
