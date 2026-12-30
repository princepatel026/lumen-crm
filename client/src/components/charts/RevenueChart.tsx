import { useEffect, useMemo, useRef, useState } from 'react';
import type { RevenuePoint } from '../../types';
import { formatCurrency } from '../../lib/format';

interface RevenueChartProps {
  data: RevenuePoint[];
  currency: string;
  height?: number;
}

function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

function niceMax(value: number): number {
  const raw = Math.max(value, 1) * 1.06;
  const rough = raw / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const step = steps.find((s) => s >= normalized) ?? 10;
  return step * magnitude * 4;
}

export function RevenueChart({ data, currency, height = 286 }: RevenueChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const update = () => setWidth(Math.max(300, Math.round(node.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const chart = useMemo(() => {
    const W = width;
    const H = height;
    const narrow = W < 480;
    const margin = { top: 18, right: 18, bottom: 32, left: narrow ? 44 : 56 };
    const plotW = W - margin.left - margin.right;
    const plotH = H - margin.top - margin.bottom;
    const max = niceMax(Math.max(...data.map((d) => Math.max(d.revenue, d.target)), 1));
    const x = (index: number) => margin.left + (data.length <= 1 ? plotW / 2 : (index / (data.length - 1)) * plotW);
    const y = (value: number) => margin.top + plotH - (Math.max(0, Math.min(value, max)) / max) * plotH;
    const points = data.map((d, index) => ({ x: x(index), y: y(d.revenue) }));
    const targetPoints = data.map((d, index) => ({ x: x(index), y: y(d.target) }));
    const line = smoothPath(points);
    const area = points.length > 0 ? `${line} L ${points[points.length - 1].x} ${margin.top + plotH} L ${points[0].x} ${margin.top + plotH} Z` : '';
    const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
    return { W, H, margin, plotW, plotH, max, points, targetPoints, line, area, ticks, narrow };
  }, [data, width, height]);

  if (data.length === 0) {
    return <div className="chart-empty">No revenue history yet. Closed-won deals will appear here.</div>;
  }

  const activePoint = active !== null ? chart.points[active] : null;
  const activeDatum = active !== null ? data[active] : null;
  const gradientId = 'revenue-area-gradient';

  return (
    <div className="chart-block">
      <div className="chart-legend" aria-hidden="true">
        <span className="chart-legend__item">
          <span className="chart-legend__swatch chart-legend__swatch--solid" /> Closed-won revenue
        </span>
        <span className="chart-legend__item">
          <span className="chart-legend__swatch chart-legend__swatch--dashed" /> Monthly target
        </span>
      </div>
      <div
        className="chart-canvas"
        ref={containerRef}
        style={{ height }}
        onMouseLeave={() => setActive(null)}
      >
        <svg
          width={chart.W}
          height={chart.H}
          viewBox={`0 0 ${chart.W} ${chart.H}`}
          role="img"
          aria-label="Closed-won revenue compared with the monthly target"
          className="revenue-svg"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2c8a58" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#2c8a58" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {chart.ticks.map((tick) => {
            const y = chart.margin.top + chart.plotH - (tick / chart.max) * chart.plotH;
            return (
              <g key={tick}>
                <line
                  x1={chart.margin.left}
                  x2={chart.margin.left + chart.plotW}
                  y1={y}
                  y2={y}
                  className="chart-grid"
                />
                <text x={chart.margin.left - 10} y={y} textAnchor="end" dominantBaseline="middle" className="chart-axis-label">
                  {formatCurrency(tick, currency, true)}
                </text>
              </g>
            );
          })}

          <path d={chart.area} fill={`url(#${gradientId})`} />
          <path d={chart.line} fill="none" stroke="#2c8a58" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="chart-line" />

          <path
            d={`M ${chart.targetPoints.map((p) => `${p.x} ${p.y}`).join(' L ')}`}
            fill="none"
            stroke="#b3ada1"
            strokeWidth="1.6"
            strokeDasharray="5 6"
            strokeLinecap="round"
          />

          {data.map((d, index) => {
            const px = chart.points[index].x;
            const isLast = index === data.length - 1;
            const showLabel = !chart.narrow || index % 2 === 0 || isLast;
            return (
              <text
                key={d.key}
                x={px}
                y={chart.H - 8}
                textAnchor={isLast ? 'end' : index === 0 ? 'start' : 'middle'}
                className={`chart-x-label ${isLast ? 'chart-x-label--current' : ''}`}
                style={{ display: showLabel ? undefined : 'none' }}
              >
                {d.label}
              </text>
            );
          })}

          {data.map((d, index) => {
            const isLast = index === data.length - 1;
            const px = chart.points[index].x;
            return (
              <circle
                key={d.key}
                cx={px}
                cy={chart.points[index].y}
                r={active === index ? 5 : isLast ? 4 : 3}
                fill={active === index || isLast ? '#1f6f48' : '#ffffff'}
                stroke="#2c8a58"
                strokeWidth="2"
                className="chart-dot"
              />
            );
          })}

          {activePoint && (
            <g pointerEvents="none">
              <line
                x1={activePoint.x}
                x2={activePoint.x}
                y1={chart.margin.top}
                y2={chart.margin.top + chart.plotH}
                className="chart-guide"
              />
              <circle cx={activePoint.x} cy={activePoint.y} r="8" fill="#2c8a58" fillOpacity="0.16" />
            </g>
          )}

          {data.map((d, index) => {
            const half = data.length > 1 ? chart.plotW / (data.length - 1) / 2 : chart.plotW / 2;
            const cx = chart.points[index].x;
            const x0 = Math.max(chart.margin.left, cx - half);
            const x1 = Math.min(chart.margin.left + chart.plotW, cx + half);
            return (
              <rect
                key={d.key}
                x={x0}
                y={chart.margin.top}
                width={Math.max(0, x1 - x0)}
                height={chart.plotH}
                fill="transparent"
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                tabIndex={-1}
                aria-label={`${d.label}: ${formatCurrency(d.revenue, currency)} against target ${formatCurrency(d.target, currency)}`}
              />
            );
          })}
        </svg>

        {activePoint && activeDatum && (
          <div
            className="chart-tooltip"
            style={{
              left: `${(activePoint.x / chart.W) * 100}%`,
              top: `${(activePoint.y / chart.H) * 100}%`,
              transform: `translate(${active !== null && active / Math.max(1, data.length - 1) > 0.68 ? 'calc(-100% - 14px)' : 'calc(-50% + 0px)'}, calc(-100% - 6px))`,
            }}
          >
            <div className="chart-tooltip__label">{activeDatum.label}</div>
            <div className="chart-tooltip__row">
              <span>Closed won</span>
              <strong>{formatCurrency(activeDatum.revenue, currency)}</strong>
            </div>
            <div className="chart-tooltip__row">
              <span>Target</span>
              <strong>{formatCurrency(activeDatum.target, currency)}</strong>
            </div>
            <div className="chart-tooltip__row chart-tooltip__row--muted">
              <span>Attainment</span>
              <span>{activeDatum.target > 0 ? `${Math.round((activeDatum.revenue / activeDatum.target) * 100)}%` : '—'}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
