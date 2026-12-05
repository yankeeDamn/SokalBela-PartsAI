const paths = {
  search: "M21 21l-5-5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z",
  camera: "M3 7h4l2-3h6l2 3h4v13H3Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  upload: "M3 15v5h18v-5 M12 16V3 M7 8l5-5 5 5",
  barcode:
    "M3 7V4h4m10 0h4v3M3 17v3h4m10 0h4v-3 M6 8v8m3-8v8m3-8v8m4-8v8m2-8v8",
  bearing:
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-5 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-4-7v1m0 12v1M5 12h1m12 0h1",
  drum: "M3 9c0-3 4-5 9-5s9 2 9 5-4 5-9 5-9-2-9-5Zm0 0v6c0 3 4 5 9 5s9-2 9-5V9m-13 0c0-1 2-2 4-2s4 1 4 2-2 2-4 2-4-1-4-2Z",
  axle: "M2 7h3v10H2z M19 7h3v10h-3z M5 10h4l2-2h2l2 2h4M5 14h4l2 2h2l2-2h4",
  cylinder: "M4 17l3 3 9-9-3-3z M14 9l5-5 2 2-5 5M3 17l-1 2 3 3 2-2",
  spring: "M3 17c6 0 9-3 14-11l4 1C17 16 11 21 4 21z M4 13c5-1 8-4 11-9",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  box: "m3 7 9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5m-9 5v10M7 5l9 5",
  factory: "M3 21V9l6 3V8l7 3V3h4l1 18z M6 16h2m3 0h2m3 0h2",
  tag: "M3 3h9l9 9-9 9-9-9z M9 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  shield: "m12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5z M8 12l3 3 5-6",
  shop: "M3 10l2-6h14l2 6M3 10q2 4 5 0 4 4 8 0 3 4 5 0 M5 13v7h14v-7 M9 20v-5h5v5",
  people:
    "M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M3 21v-2a7 7 0 0 1 14 0v2 M17 5a4 4 0 0 1 0 7m1 3q4 0 4 5",
  order: "M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6m-6 4h6",
  chart: "M3 3v18h18 M7 16v-4m5 4V7m5 9v-7",
  settings:
    "M3 6h6m4 0h8M3 17h10m4 0h4 M13 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm4 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  panel: "M3 4h18v16H3z M9 4v16",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
  pause: "M8 5v14M16 5v14",
  play: "m7 4 12 8-12 8z",
  refresh:
    "M20 10a8 8 0 0 0-14-5L3 8m0-5v5h5 M4 14a8 8 0 0 0 14 5l3-3m0 5v-5h-5",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  layers: "m3 8 9-5 9 5-9 5z M3 12l9 5 9-5M3 16l9 5 9-5",
} as const;
export type IconName = keyof typeof paths;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
