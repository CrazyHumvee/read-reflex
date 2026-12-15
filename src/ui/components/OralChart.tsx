import type { OralReadingSample } from '../../domain/records';
import { canShowTrend, MIN_POINTS_FOR_TREND } from '../../domain/scoring/stats';
import { formatLocalDate } from '../../domain/timing/dates';

const WIDTH = 320;
const HEIGHT = 160;
const PAD = { top: 16, right: 12, bottom: 24, left: 36 };

export function OralChart({ samples, title }: { samples: OralReadingSample[]; title: string }) {
  const points = samples.filter((sample) => sample.wcpm !== undefined).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (points.length === 0) return null;
  const values = points.map((sample) => sample.wcpm as number);
  const max = Math.max(...values) * 1.15;
  const min = Math.max(0, Math.min(...values) * 0.8);
  const innerWidth = WIDTH - PAD.left - PAD.right;
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) => PAD.left + (points.length === 1 ? innerWidth / 2 : (index / (points.length - 1)) * innerWidth);
  const y = (value: number) => PAD.top + innerHeight - ((value - min) / Math.max(1, max - min)) * innerHeight;
  const showLine = canShowTrend(points.length);
  const path = points.map((sample, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(sample.wcpm as number).toFixed(1)}`).join(' ');

  return (
    <figure className="chart">
      <figcaption className="coach-label">{title}</figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${title}: ${values.join(', ')} correct words per minute`}>
        {[min, (min + max) / 2, max].map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} className="grid" />
            <text x={PAD.left - 6} y={y(tick) + 4} textAnchor="end" className="axis">
              {Math.round(tick)}
            </text>
          </g>
        ))}
        {showLine && <path d={path} className="line" />}
        {points.map((sample, index) => (
          <circle key={sample.id} cx={x(index)} cy={y(sample.wcpm as number)} r={4} className="dot" />
        ))}
        <text x={PAD.left} y={HEIGHT - 6} className="axis">
          {formatLocalDate(points[0].createdAt)}
        </text>
        {points.length > 1 && (
          <text x={WIDTH - PAD.right} y={HEIGHT - 6} textAnchor="end" className="axis">
            {formatLocalDate(points[points.length - 1].createdAt)}
          </text>
        )}
      </svg>
      {!showLine && (
        <p className="muted small" style={{ margin: 0 }}>
          A trend appears after {MIN_POINTS_FOR_TREND} comparable checks. One check can swing a lot from day to day.
        </p>
      )}
      <table className="metrics small">
        <thead>
          <tr>
            <th>Date</th>
            <th>Words/min</th>
            <th>Accuracy</th>
            <th>Questions</th>
          </tr>
        </thead>
        <tbody>
          {points.map((sample) => (
            <tr key={sample.id}>
              <td>{formatLocalDate(sample.createdAt)}</td>
              <td>{sample.wcpm}</td>
              <td>
                {sample.attemptedWords - sample.errors}/{sample.attemptedWords}
              </td>
              <td>{sample.comprehensionTotal ? `${sample.comprehensionCorrect}/${sample.comprehensionTotal}` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
