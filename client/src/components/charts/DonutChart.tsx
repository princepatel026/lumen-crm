import { formatCurrency } from '../../lib/format';

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  slices: DonutSlice[];
  total: number;
  centerLabel: string;
  totalLabel?: string;
  currency?: string;
  size?: number;
  thickness?: number;
  formatValue?: (value: number) => string;
}

export function DonutChart({
  slices,
  total,
  centerLabel,
  totalLabel,
  currency = 'USD',
  size = 188,
  thickness = 22,
  formatValue,
}: DonutChartProps) {
  const display = formatValue ?? ((value: number) => formatCurrency(value, currency, true));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  const visible = slices.filter((slice) => slice.value > 0);
  const safeTotal = total > 0 ? total : visible.reduce((sum, slice) => sum + slice.value, 0);
  let offset = 0;

  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={totalLabel ?? centerLabel}>
        <circle cx={center} cy={center} r={radius} fill="none" stroke="#efebe3" strokeWidth={thickness} />
        {safeTotal > 0 &&
          visible.map((slice) => {
            const fraction = slice.value / safeTotal;
            const gap = visible.length > 1 ? Math.min(3, fraction * circumference * 0.35) : 0;
            const dash = Math.max(0, fraction * circumference - gap);
            const element = (
              <circle
                key={slice.label}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={thickness}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset * circumference}
                transform={`rotate(-90 ${center} ${center})`}
                strokeLinecap="butt"
              >
                <title>{`${slice.label}: ${display(slice.value)}`}</title>
              </circle>
            );
            offset += fraction;
            return element;
          })}
      </svg>
      <div className="donut__center">
        <span className="donut__value">{safeTotal > 0 ? display(safeTotal) : '—'}</span>
        <span className="donut__label">{centerLabel}</span>
      </div>
    </div>
  );
}
