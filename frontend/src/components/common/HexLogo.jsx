export function HexLogo({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M18 2L31.856 10V26L18 34L4.144 26V10L18 2Z"
        fill="rgba(245, 158, 11, 0.14)"
        stroke="#F59E0B"
        strokeWidth="2"
      />
      <path
        d="M18 8.5L26.2 13.25V22.75L18 27.5L9.8 22.75V13.25L18 8.5Z"
        fill="rgba(56, 189, 248, 0.12)"
        stroke="#38BDF8"
        strokeWidth="1.5"
      />
      <circle cx="18" cy="18" r="2.6" fill="#F59E0B" />
    </svg>
  );
}
