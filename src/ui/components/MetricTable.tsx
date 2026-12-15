import type { MetricRow } from '../metric-rows';

export function MetricTable({ rows, empty }: { rows: MetricRow[]; empty: string }) {
  if (rows.length === 0) return <p className="muted small">{empty}</p>;
  const groups = [...new Set(rows.map((row) => row.group))];
  return (
    <div className="stack" style={{ gap: 12 }}>
      {groups.map((group) => (
        <table key={group} className="metrics">
          <caption>{group}</caption>
          <tbody>
            {rows
              .filter((row) => row.group === group)
              .map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>
                    {row.value}
                    {row.detail && <span className="muted small"> · {row.detail}</span>}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}
