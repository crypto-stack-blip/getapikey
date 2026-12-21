interface BrandProps {
  compact?: boolean;
}

export function Brand({ compact = false }: BrandProps) {
  return (
    <div className="brand" aria-label="Arc AI Studio">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2.2c.92 5.42 4.38 8.88 9.8 9.8-5.42.92-8.88 4.38-9.8 9.8-.92-5.42-4.38-8.88-9.8-9.8 5.42-.92 8.88-4.38 9.8-9.8Z"
            fill="currentColor"
          />
          <circle cx="19" cy="4.6" r="1.7" fill="currentColor" opacity=".7" />
        </svg>
      </span>
      {!compact && (
        <span className="brand-name">
          <strong>Arc</strong> AI Studio
        </span>
      )}
    </div>
  );
}
