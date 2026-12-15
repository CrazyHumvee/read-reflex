interface CounterProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}

export function Counter({ label, value, onChange, min = 0, max = 999 }: CounterProps) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <span className="coach-label">{label}</span>
      <div className="counter">
        <button className="btn" onClick={() => onChange(Math.max(min, value - 1))} aria-label={`${label}: subtract one`} disabled={value <= min}>
          −
        </button>
        <div className="value" aria-live="polite">
          {value}
        </div>
        <button className="btn" onClick={() => onChange(Math.min(max, value + 1))} aria-label={`${label}: add one`} disabled={value >= max}>
          +
        </button>
      </div>
    </div>
  );
}
