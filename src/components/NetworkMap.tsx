import React, { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { Facility, RedistributionProposal, StockoutPrediction } from '../engine/types';

interface NetworkMapProps {
  facilities: Facility[];
  predictions: StockoutPrediction[];
  proposals: RedistributionProposal[];
  onSelectFacility: (id: string) => void;
}

export const NetworkMap: React.FC<NetworkMapProps> = ({
  facilities,
  predictions,
  proposals,
  onSelectFacility,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const facilityStats = useMemo(() => {
    const map = new Map<
      string,
      { totalStock: number; minDays: number; status: 'critical' | 'surplus' | 'healthy' }
    >();
    for (const fac of facilities) {
      const preds = predictions.filter((p) => p.facilityId === fac.id);
      const totalStock = preds.reduce((s, p) => s + p.currentStock, 0);
      const minDays = preds.length > 0 ? Math.min(...preds.map((p) => p.daysUntilStockout)) : 99;
      const hasSurplus = preds.some((p) => p.currentStock >= 60 && p.daysUntilStockout > 20);
      const status = minDays <= 7 ? 'critical' : hasSurplus ? 'surplus' : 'healthy';
      map.set(fac.id, { totalStock, minDays, status });
    }
    return map;
  }, [facilities, predictions]);

  const facMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const activeProposals = proposals.filter((p) => p.status !== 'Rejected').slice(0, 4);

  return (
    <div className="glass-card glass-card-hover rounded-2xl p-4 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-white">Facility Inventory Overview</h3>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-slate-300">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> Surplus
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> At Risk
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-400" /> Balanced
          </span>
        </div>
      </div>

      <div className="relative rounded-xl bg-[#071124]/90 border border-sky-500/15 overflow-hidden">
        <svg viewBox="0 0 400 220" className="w-full h-auto">
          <defs>
            <radialGradient id="gridGlow" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="rgba(56, 189, 248, 0.14)" />
              <stop offset="100%" stopColor="rgba(6, 11, 22, 0)" />
            </radialGradient>
          </defs>
          <rect width="400" height="220" fill="url(#gridGlow)" />

          {/* Subtle stylized map grid */}
          {[40, 80, 120, 160, 200].map((y) => (
            <line key={`h-${y}`} x1="0" y1={y} x2="400" y2={y} stroke="rgba(56,189,248,0.06)" />
          ))}
          {[60, 120, 180, 240, 300, 360].map((x) => (
            <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="220" stroke="rgba(56,189,248,0.06)" />
          ))}

          {/* Transfer Arcs */}
          {activeProposals.map((prop) => {
            const from = facMap.get(prop.fromFacilityId);
            const to = facMap.get(prop.toFacilityId);
            if (!from || !to) return null;
            const x1 = (from.coords.x / 100) * 360 + 20;
            const y1 = (from.coords.y / 100) * 180 + 20;
            const x2 = (to.coords.x / 100) * 360 + 20;
            const y2 = (to.coords.y / 100) * 180 + 20;
            const mx = (x1 + x2) / 2;
            const my = Math.min(y1, y2) - 26;
            const isApproved = prop.status === 'Approved';

            return (
              <path
                key={prop.id}
                d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                fill="none"
                stroke={isApproved ? '#10b981' : '#38bdf8'}
                strokeWidth={isApproved ? 2.4 : 1.8}
                strokeOpacity={0.85}
                className={isApproved ? '' : 'animate-dash-flow'}
              />
            );
          })}

          {/* Facility Nodes */}
          {facilities.map((fac) => {
            const cx = (fac.coords.x / 100) * 360 + 20;
            const cy = (fac.coords.y / 100) * 180 + 20;
            const stat = facilityStats.get(fac.id) ?? { totalStock: 0, minDays: 99, status: 'healthy' };
            const color =
              stat.status === 'critical' ? '#f43f5e' : stat.status === 'surplus' ? '#10b981' : '#38bdf8';
            const isHovered = hoveredId === fac.id;

            return (
              <g
                key={fac.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(fac.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectFacility(fac.id)}
              >
                <circle cx={cx} cy={cy} r={isHovered ? 18 : 14} fill={color} fillOpacity={0.18} />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 8 : 6.5}
                  fill={color}
                  stroke="#071124"
                  strokeWidth={2}
                />
                <text
                  x={cx}
                  y={cy + 18}
                  textAnchor="middle"
                  className="fill-slate-200 text-[10px] font-medium"
                >
                  {fac.shortName}
                </text>

                {/* Status Callout Pill */}
                {(stat.status === 'critical' || stat.status === 'surplus' || isHovered) && (
                  <g transform={`translate(${Math.min(306, Math.max(8, cx - 44))}, ${Math.max(4, cy - 34)})`}>
                    <rect
                      width="88"
                      height="22"
                      rx="6"
                      fill={
                        stat.status === 'critical'
                          ? 'rgba(159, 18, 57, 0.92)'
                          : stat.status === 'surplus'
                            ? 'rgba(6, 95, 70, 0.92)'
                            : 'rgba(15, 23, 42, 0.92)'
                      }
                      stroke={color}
                      strokeOpacity="0.6"
                    />
                    <text x="44" y="14" textAnchor="middle" className="fill-white text-[9px] font-semibold">
                      {stat.status === 'critical'
                        ? `At Risk (${stat.minDays}d)`
                        : stat.status === 'surplus'
                          ? `Surplus (${stat.totalStock})`
                          : `${stat.totalStock} units`}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
