import { cn } from '@qrmaster/ui';

/** Compact gradient logo mark. */
export function QrMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9', className)} aria-hidden="true">
      <defs>
        <linearGradient id="qrm-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#a855f7" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill="url(#qrm-mark)" />
      <g fill="#fff">
        <path d="M12 12h16v16H12zm4 4v8h8v-8z" fillRule="evenodd" />
        <path d="M36 12h16v16H36zm4 4v8h8v-8z" fillRule="evenodd" />
        <path d="M12 36h16v16H12zm4 4v8h8v-8z" fillRule="evenodd" />
        <rect x="38" y="37" width="5.5" height="5.5" rx="1.2" />
        <rect x="47" y="36" width="5" height="5" rx="1.2" />
        <rect x="36" y="47" width="5" height="5" rx="1.2" />
        <rect x="45" y="45" width="7" height="7" rx="1.6" />
      </g>
    </svg>
  );
}
