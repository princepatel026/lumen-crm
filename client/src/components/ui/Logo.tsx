interface LogoProps {
  compact?: boolean;
  className?: string;
}

export function Logo({ compact = false, className = '' }: LogoProps) {
  return (
    <div className={`brand ${className}`} aria-label="Lumen CRM">
      <span className="brand__mark" aria-hidden="true">
        <svg viewBox="0 0 36 36" width="36" height="36">
          <rect width="36" height="36" rx="11" fill="#C9F26B" />
          <path
            d="M12.5 9.5v17h12"
            stroke="#12271F"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <circle cx="24.5" cy="11.5" r="2.4" fill="#12271F" />
        </svg>
      </span>
      {!compact && (
        <span className="brand__word">
          lumen
          <span className="brand__tag">CRM</span>
        </span>
      )}
    </div>
  );
}
