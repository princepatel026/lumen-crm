import type { CSSProperties, ReactNode } from 'react';
import { AlertCircle, Loader2, RefreshCw, type LucideIcon } from 'lucide-react';

export function Spinner({ size = 18, className = '' }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={`spin ${className}`} aria-hidden="true" />;
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon">
        <Icon size={24} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="empty-state empty-state--error">
      <span className="empty-state__icon">
        <AlertCircle size={24} />
      </span>
      <h3>We couldn&rsquo;t load this view</h3>
      <p>{message}</p>
      {onRetry && (
        <div className="empty-state__action">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      )}
    </div>
  );
}

export function Skeleton({
  width = '100%',
  height = 16,
  radius = 8,
  className = '',
  style,
}: {
  width?: string | number;
  height?: string | number;
  radius?: string | number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      className={`skeleton ${className}`}
      style={{ width, height, borderRadius: radius, ...style }}
      aria-hidden="true"
    />
  );
}

export function PageLoader() {
  return (
    <div className="boot-screen">
      <div className="boot-screen__mark">
        <svg viewBox="0 0 36 36" width="48" height="48" aria-hidden="true">
          <rect width="36" height="36" rx="11" fill="#C9F26B" />
          <path d="M12.5 9.5v17h12" stroke="#12271F" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <circle cx="24.5" cy="13.5" r="2.4" fill="#12271F" />
        </svg>
      </div>
      <div className="boot-screen__text">Opening your workspace…</div>
    </div>
  );
}
