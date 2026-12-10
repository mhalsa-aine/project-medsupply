import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Clock,
  HeartPulse,
  Pill,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AIDecisionInsight,
  Facility,
  IntelligenceSnapshot,
  InventoryBatch,
  Medicine,
} from '../engine/types';
import { ForecastChart } from './ForecastChart';
import { NetworkMap } from './NetworkMap';
import { DigitalTwinCopilot } from './DigitalTwinCopilot';
import {
  computeDigitalTwinComparison,
  runMonteCarloRisk,
} from '../engine/monteCarlo';
import type { NavTab } from './Sidebar';

interface DashboardViewProps {
  snapshot: IntelligenceSnapshot;
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  onApproveTransfer: (proposalId: string) => void;
  onNavigate: (tab: NavTab) => void;
  onInspectInsight: (insight: AIDecisionInsight) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  snapshot,
  facilities,
  medicines,
  batches,
  onApproveTransfer,
  onNavigate,
  onInspectInsight,
}) => {
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>(facilities[0]?.id ?? 'fac-a');

  const facMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  // Keep selectedFacilityId valid when switching scenarios
  const activeFacId = facMap.has(selectedFacilityId) ? selectedFacilityId : facilities[0]?.id ?? '';

  const topProposal =
    snapshot.redistributionProposals.find((p) => p.status === 'Recommended') ??
    snapshot.redistributionProposals[0];

  // Inventory & Expiry summary rows (top 5 most urgent or medicines)
  const inventorySummaryRows = useMemo(() => {
    return medicines.slice(0, 5).map((med) => {
      const medPreds = snapshot.predictions.filter((p) => p.medicineId === med.id);
      const mostUrgentPred = [...medPreds].sort((a, b) => a.daysUntilStockout - b.daysUntilStockout)[0];
      const medBatches = batches
        .filter((b) => b.medicineId === med.id && b.quantity > 0)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      const earliestExpiry = medBatches[0]?.expiryDate ?? 'N/A';

      let status: 'Critical' | 'Expiring Soon' | 'Healthy' = 'Healthy';
      if (mostUrgentPred && mostUrgentPred.riskLevel === 'Critical') {
        status = 'Critical';
      } else if (
        snapshot.expiryAlerts.some((e) => e.medicineId === med.id && e.riskLevel !== 'Healthy')
      ) {
        status = 'Expiring Soon';
      }

      return {
        med,
        stock: mostUrgentPred?.currentStock ?? 0,
        facilityName: mostUrgentPred ? facMap.get(mostUrgentPred.facilityId)?.shortName ?? '' : '',
        earliestExpiry,
        status,
      };
    });
  }, [medicines, snapshot.predictions, snapshot.expiryAlerts, batches, facMap]);

  const topInsights = snapshot.insights.slice(0, 3);
  const monteCarlo = useMemo(() => runMonteCarloRisk(snapshot.predictions), [snapshot.predictions]);
  const digitalTwin = useMemo(
    () => computeDigitalTwinComparison(snapshot, medicines),
    [snapshot, medicines]
  );

  return (
    <div className="space-y-4">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-card glass-card-hover rounded-2xl p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
            <Pill className="w-6 h-6 text-sky-400" />
          </div>
          <div>
            <div className="text-xs text-slate-400">Total Medicines Tracked</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold text-white">{snapshot.kpis.totalMedicinesTracked}</span>
              <span className="text-xs font-medium text-emerald-400">
                {snapshot.kpis.totalUnitsInNetwork.toLocaleString()} units
              </span>
            </div>
          </div>
        </div>

        <div
          onClick={() => onNavigate('predictions')}
          className="glass-card glass-card-hover rounded-2xl p-4 flex items-center gap-4 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6 text-rose-400" />
          </div>
          <div>
            <div className="text-xs text-slate-400">At Risk of Stockout (7d)</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold text-white">{snapshot.kpis.atRiskOfStockoutCount}</span>
              <span className="text-xs font-medium text-rose-400">Immediate action</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => onNavigate('inventory')}
          className="glass-card glass-card-hover rounded-2xl p-4 flex items-center gap-4 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <div className="text-xs text-slate-400">Expiring Soon (within 30d)</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold text-white">{snapshot.kpis.expiringSoonCount}</span>
              <span className="text-xs font-medium text-amber-400">FEFO monitored</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => onNavigate('redistribution')}
          className="glass-card glass-card-hover rounded-2xl p-4 flex items-center gap-4 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
            <ArrowLeftRight className="w-6 h-6 text-cyan-400" />
          </div>
          <div>
            <div className="text-xs text-slate-400">Suggested Transfers</div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-bold text-white">{snapshot.kpis.suggestedTransfersCount}</span>
              <span className="text-xs font-medium text-cyan-300">AI matched</span>
            </div>
          </div>
        </div>
      </div>

      {/* Middle 3-Column Row: Forecast + Network Map + AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4">
          <ForecastChart
            predictions={snapshot.predictions}
            medicines={medicines}
            facilities={facilities}
            selectedFacilityId={activeFacId}
            onSelectFacility={setSelectedFacilityId}
          />
        </div>

        <div className="lg:col-span-4">
          <NetworkMap
            facilities={facilities}
            predictions={snapshot.predictions}
            proposals={snapshot.redistributionProposals}
            onSelectFacility={setSelectedFacilityId}
          />
        </div>

        {/* AI Recommendations */}
        <div className="lg:col-span-4 glass-card glass-card-hover rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">AI Recommendations</h3>
            </div>
            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/25">
              Explainable AI
            </span>
          </div>

          <div className="space-y-2.5 flex-1">
            {topInsights.map((ins) => {
              const colorClasses =
                ins.severity === 'critical'
                  ? 'bg-rose-950/45 border-rose-500/35'
                  : ins.severity === 'warning'
                    ? 'bg-emerald-950/35 border-emerald-500/30'
                    : 'bg-indigo-950/40 border-indigo-500/30';

              const btnClasses =
                ins.severity === 'critical'
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : ins.severity === 'warning'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white';

              const btnLabel =
                ins.category === 'Stockout'
                  ? 'Take Action'
                  : ins.category === 'Redistribution'
                    ? 'View Plan'
                    : 'Review';

              return (
                <div
                  key={ins.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${colorClasses}`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{ins.title}</div>
                    <div className="text-[11px] text-slate-300 mt-0.5 line-clamp-2">{ins.summary}</div>
                  </div>
                  <button
                    onClick={() => onInspectInsight(ins)}
                    className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${btnClasses}`}
                  >
                    {btnLabel}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Row: Inventory & Expiry Analysis + Smart Redistribution Plan + Expected Impact */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Inventory & Expiry Analysis */}
        <div className="lg:col-span-5 glass-card glass-card-hover rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white">Inventory & Expiry Analysis</h3>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              View all →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700/60">
                  <th className="pb-2 font-medium">Medicine</th>
                  <th className="pb-2 font-medium">Lowest Stock</th>
                  <th className="pb-2 font-medium">Expiry (Earliest)</th>
                  <th className="pb-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {inventorySummaryRows.map(({ med, stock, facilityName, earliestExpiry, status }) => (
                  <tr key={med.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 font-medium text-slate-100">{med.name.split(' (')[0]}</td>
                    <td className="py-2.5">
                      <span className={status === 'Critical' ? 'text-rose-400 font-semibold' : 'text-slate-200'}>
                        {stock} {med.unit}
                      </span>
                      <span className="text-[10px] text-slate-400 ml-1">({facilityName})</span>
                    </td>
                    <td className="py-2.5 text-slate-300">{earliestExpiry}</td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          status === 'Critical'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                            : status === 'Expiring Soon'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                        }`}
                      >
                        {status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Smart Redistribution Plan */}
        <div className="lg:col-span-4 glass-card glass-card-hover rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">Smart Redistribution Plan</h3>
            </div>
            <button
              onClick={() => onNavigate('redistribution')}
              className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              All plans →
            </button>
          </div>

          {topProposal ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 rounded-xl bg-sky-950/60 border border-sky-500/30 p-3 text-center">
                  <div className="text-xs font-semibold text-white">
                    {facMap.get(topProposal.fromFacilityId)?.shortName}
                  </div>
                  <div className="text-[11px] text-sky-300 mt-0.5">({topProposal.donorStockBefore} units)</div>
                </div>
                <div className="flex flex-col items-center px-1">
                  <ArrowRight className="w-5 h-5 text-emerald-400" />
                  <span className="text-[10px] font-bold text-emerald-300">+{topProposal.quantity}</span>
                </div>
                <div className="flex-1 rounded-xl bg-rose-950/50 border border-rose-500/35 p-3 text-center">
                  <div className="text-xs font-semibold text-white">
                    {facMap.get(topProposal.toFacilityId)?.shortName}
                  </div>
                  <div className="text-[11px] text-rose-300 mt-0.5">
                    ({topProposal.recipientStockBefore} units)
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-300 bg-slate-900/60 rounded-lg p-2.5 border border-slate-700/50">
                <span className="font-semibold text-sky-300">
                  {medMap.get(topProposal.medicineId)?.name.split(' (')[0]}:
                </span>{' '}
                {topProposal.rationale}
              </div>

              {topProposal.status === 'Recommended' ? (
                <button
                  onClick={() => onApproveTransfer(topProposal.id)}
                  className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve & Execute Transfer
                </button>
              ) : (
                <div className="text-center text-xs font-semibold text-emerald-400 py-1.5 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Transfer {topProposal.status}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-6 text-xs text-emerald-300">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-400" />
              All facilities are balanced. No urgent transfers needed!
            </div>
          )}
        </div>

        {/* Expected Impact */}
        <div className="lg:col-span-3 glass-card glass-card-hover rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white">Expected Impact</h3>
            <span className="text-[11px] font-semibold text-emerald-400">
              +${snapshot.impactMetrics.estimatedSavingsUsd.toLocaleString()} saved
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center my-auto">
            <div className="rounded-xl bg-slate-900/60 border border-emerald-500/20 p-2.5">
              <ShieldCheck className="w-6 h-6 text-emerald-400 mx-auto mb-1.5" />
              <div className="text-[10px] text-slate-400 leading-tight">Stockout Risk</div>
              <div className="text-base font-bold text-emerald-400 mt-1">
                ↓ {snapshot.impactMetrics.stockoutRiskReductionPct}%
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/60 border border-sky-500/20 p-2.5">
              <Trash2 className="w-6 h-6 text-sky-400 mx-auto mb-1.5" />
              <div className="text-[10px] text-slate-400 leading-tight">Medicine Waste</div>
              <div className="text-base font-bold text-sky-400 mt-1">
                ↓ {snapshot.impactMetrics.medicineWasteReductionPct}%
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/60 border border-cyan-500/20 p-2.5">
              <HeartPulse className="w-6 h-6 text-cyan-400 mx-auto mb-1.5" />
              <div className="text-[10px] text-slate-400 leading-tight">Patient Care</div>
              <div className="text-base font-bold text-cyan-300 mt-1">
                ↑ {snapshot.impactMetrics.patientCareContinuityPct}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Novelty Layer: 14-Day Digital Twin & Ask MedSupply AI Copilot */}
      <DigitalTwinCopilot
        snapshot={snapshot}
        monteCarlo={monteCarlo}
        digitalTwin={digitalTwin}
        facilities={facilities}
        medicines={medicines}
        onApproveTransfer={onApproveTransfer}
      />
    </div>
  );
};
