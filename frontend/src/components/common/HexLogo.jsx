export function HexLogo({ size = 30 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="solarHexGrad" x1="0" y1="0" x2="36" y2="36">
          <stop offset="0%" stopColor="#FFB800" />
          <stop offset="100%" stopColor="#FF5E1A" />
        </linearGradient>
      </defs>
      <path
        d="M18 2L31.856 10V26L18 34L4.144 26V10L18 2Z"
        fill="rgba(255, 184, 0, 0.14)"
        stroke="url(#solarHexGrad)"
        strokeWidth="2.2"
      />
      <path
        d="M18 8.5L26.2 13.25V22.75L18 27.5L9.8 22.75V13.25L18 8.5Z"
        fill="rgba(168, 85, 247, 0.16)"
        stroke="#38BDF8"
        strokeWidth="1.5"
      />
      <circle cx="18" cy="18" r="3" fill="#FFB800" />
    </svg>
  );
}
