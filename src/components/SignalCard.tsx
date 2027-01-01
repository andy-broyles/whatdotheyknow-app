import { useId, type ReactNode } from 'react';

type IconTone = 'blue' | 'green' | 'yellow' | 'red' | 'purple';

function CardInfo({ text }: { text: string }) {
  const tooltipId = useId();
  return (
    <button
      type="button"
      className="info-trigger"
      aria-label="How did we measure this?"
      aria-describedby={tooltipId}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          (e.currentTarget as HTMLButtonElement).blur();
        }
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/>
        <path d="M12 16v-4M12 8h.01"/>
      </svg>
      <span id={tooltipId} className="info-tooltip" role="tooltip">{text}</span>
    </button>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return <p className="card-tip"><strong>What you can do:</strong> {children}</p>;
}

export function SignalCard({
  id,
  icon,
  iconTone,
  title,
  info,
  status,
  explanation,
  tip,
  loading = false,
  loadingLabel = 'Loading...',
  footer,
  children,
}: {
  id?: string;
  icon: ReactNode;
  iconTone: IconTone;
  title: string;
  info: string;
  status?: ReactNode;
  explanation: string;
  tip: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="card" id={id}>
      <div className="card-header">
        <div className="card-title">
          <div className={`card-icon ${iconTone}`}>{icon}</div>
          <h3>{title}<CardInfo text={info} /></h3>
        </div>
        {status}
      </div>
      <div className="card-content">
        {loading ? (
          <div className="loading"><div className="spinner"></div> {loadingLabel}</div>
        ) : children}
      </div>
      {footer}
      <details className="card-more">
        <summary>Details</summary>
        <p className="card-explanation">{explanation}</p>
        <Tip>{tip}</Tip>
        <p className="card-how">{info}</p>
      </details>
    </div>
  );
}
