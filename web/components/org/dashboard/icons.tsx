/** Small stroke icons used across the dashboard (inherit currentColor). */
const base = { "aria-hidden": true, fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const PlusIcon = ({ size = 16 }: { size?: number }) => (
  <svg {...base} width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.6">
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const DownloadIcon = () => (
  <svg {...base} width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.4">
    <path d="M12 4v12M6 10l6 6 6-6M4 20h16" />
  </svg>
);
export const ShareIcon = () => (
  <svg {...base} width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.2">
    <path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
);
export const LinkIcon = () => (
  <svg {...base} width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.2">
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
export const ChevronDown = () => (
  <svg {...base} width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.2" stroke="#9A9A9A">
    <path d="M6 9l6 6 6-6" />
  </svg>
);
export const ChevronRight = () => (
  <svg {...base} width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.2" stroke="#5A5A5A">
    <path d="M9 6l6 6-6 6" />
  </svg>
);
export const CloseIcon = () => (
  <svg {...base} width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.4">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const PlayIcon = ({ size = 20 }: { size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="#000">
    <path d="M7 4l13 8-13 8z" />
  </svg>
);
