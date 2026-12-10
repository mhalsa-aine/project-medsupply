import React, { useMemo } from 'react';
import { TrendingDown } from 'lucide-react';
import type { Facility, Medicine, StockoutPrediction } from '../engine/types';

interface ForecastChartProps {
  predictions: StockoutPrediction[];
  medicines: Medicine[];
  facilities: Facility[];
  selectedFacilityId: string;
  onSelectFacility: (id: string) => void;
}

const LINE_COLORS = ['#f43f5e', '#38bdf8', '#a855f7', '#10b981'];

export const ForecastChart: React.FC<ForecastChartProps> = ({
  predictions,
  medicines,
  facilities,
  selectedFacilityId,
  onSelectFacility,
}) => {
  const facilityPreds = useMemo(() => {
    const filtered = predictions.filter((p) => p.facilityId === selectedFacilityId);
    // Show top 3 most urgent medicines at this facility
    return filtered.slice(0, 3);
  }, [predictions, selectedFacilityId]);

  const medMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  const maxStock = useMemo(() => {
    let m = 25;
    for (const p of facilityPreds) {
      for (const pt of p.projectedSeries) {
        if (pt.projectedStock > m) m = pt.projectedStock;
      }
    }
    return Math.ceil(m / 25) * 25;
  }, [facilityPreds]);

  const mostUrgent = facilityPreds[0];
  const width = 460;
  const height = 210;
  const padL = 38;
  const padR = 18;
  const padT = 22;
  const padB = 28;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const toX = (day: number, totalDays: number) => padL + (day / Math.max(1, totalDays)) * chartW;
  const toY = (val: number) => padT + chartH - (Math.min(maxStock, Math.max(0, val)) / maxStock) * chartH;

  return (
    <div className="glass-card glass-card-hover rounded-2xl p-4 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <TrendingDown className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-white">Predictive Stockout Forecast</h3>
        </div>
        <select
          aria-label="Select facility for stockout forecast"
          value={selectedFacilityId}
          onChange={(e) => onSelectFacility(e.target.value)}
          className="bg-slate-900/90 border border-sky-500/25 rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
        >
          {facilities.map((f) => (
            <option key={f.id} value={f.id}>
              {f.shortName}
            </option>
          ))}
        </select>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 mb-1 text-[11px] text-slate-300">
        {facilityPreds.map((p, idx) => {
          const med = medMap.get(p.medicineId);
          return (
            <div key={p.medicineId} className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
              />
              <span className="truncate max-w-[125px]">{med?.name.split(' (')[0] ?? p.medicineId}</span>
            </div>
          );
        })}
      </div>

      {/* SVG Chart */}
      <div className="relative w-full">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = Math.round(maxStock * t);
            const y = toY(val);
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.12)"
                  strokeDasharray="3 3"
                />
                <text x={padL - 8} y={y + 3} textAnchor="end" className="fill-slate-400 text-[10px]">
                  {val}
                </text>
              </g>
            );
          })}

          {/* X-axis ticks */}
          {[0, 3, 7, 14].map((d) => {
            const totalDays = facilityPreds[0]?.projectedSeries.length ? facilityPreds[0].projectedSeries.length - 1 : 14;
            if (d > totalDays) return null;
            const x = toX(d, totalDays);
            return (
              <text key={d} x={x} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">
                {d === 0 ? 'Today' : `${d} Days`}
              </text>
            );
          })}

          {/* Lines */}
          {facilityPreds.map((p, idx) => {
            const totalDays = p.projectedSeries.length - 1;
            const color = LINE_COLORS[idx % LINE_COLORS.length];
            const pathD = p.projectedSeries
              .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.day, totalDays)} ${toY(pt.projectedStock)}`)
              .join(' ');

            return (
              <g key={p.medicineId}>
                <path d={pathD} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
                {/* Highlight zero-crossing / stockout point */}
                {p.daysUntilStockout <= totalDays && (
                  <circle
                    cx={toX(p.daysUntilStockout, totalDays)}
                    cy={toY(0)}
                    r={4.5}
                    fill={color}
                    stroke="#060b16"
                    strokeWidth={2}
                  />
                )}
              </g>
            );
          })}

          {/* Callout badge for most urgent stockout */}
          {mostUrgent && mostUrgent.daysUntilStockout <= 14 && (
            <g
              transform={`translate(${Math.min(
                width - 135,
                Math.max(padL + 10, toX(mostUrgent.daysUntilStockout, 14) - 55)
              )}, ${Math.max(8, toY(mostUrgent.currentStock * 0.45) - 34)})`}
            >
              <rect width="124" height="34" rx="8" fill="#be123c" stroke="#fda4af" strokeOpacity="0.45" />
              <text x="62" y="14" textAnchor="middle" className="fill-white text-[10px] font-semibold">
                Stockout Risk in
              </text>
              <text x="62" y="27" textAnchor="middle" className="fill-rose-100 text-[11px] font-bold">
                {mostUrgent.daysUntilStockout} Days
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
