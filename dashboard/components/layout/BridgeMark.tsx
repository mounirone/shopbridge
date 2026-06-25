export function BridgeMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="4" cy="14" r="2.5" fill="#3454D1" />
      <circle cx="16" cy="14" r="2.5" fill="#3454D1" />
      <path d="M3 11C5 6 8 4 10 4s5 2 7 7" stroke="#3454D1" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
