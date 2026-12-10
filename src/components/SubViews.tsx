import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  PlusCircle,
  Search,
  ShoppingCart,
  Snowflake,
  Truck,
  XCircle,
} from 'lucide-react';
import type {
  AuditLogEntry,
  EngineSettings,
  Facility,
  IntelligenceSnapshot,
  Medicine,
} from '../engine/types';

/* -------------------------------------------------------------------------- */
/* 1. INVENTORY & EXPIRY VIEW                                                 */
/* -------------------------------------------------------------------------- */
export const InventoryView: React.FC<{
  snapshot: IntelligenceSnapshot;
  facilities: Facility[];
  medicines: Medicine[];
  onAddBatch: (facilityId: string, medicineId: string, quantity: number, expiryDate: string) => void;
}> = ({ snapshot, facilities, medicines, onAddBatch }) => {
  const [search, setSearch] = useState('');
  const [facFilter, setFacFilter] = useState('all');
  const [newFac, setNewFac] = useState(facilities[0]?.id ?? '');
  const [newMed, setNewMed] = useState(medicines[0]?.id ?? '');
  const [newQty, setNewQty] = useState(30);
  const [newExpiry, setNewExpiry] = useState('2027-02-15');

  const facMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  const rows = useMemo(() => {
    return snapshot.expiryAlerts.filter((e) => {
      if (facFilter !== 'all' && e.facilityId !== facFilter) return false;
      const med = medMap.get(e.medicineId);
      const fac = facMap.get(e.facilityId);
      const q = search.toLowerCase();
      return (
        !q ||
        med?.name.toLowerCase().includes(q) ||
        fac?.shortName.toLowerCase().includes(q) ||
        e.batchNumber.toLowerCase().includes(q)
      );
    });
  }, [snapshot.expiryAlerts, facFilter, search, medMap, facMap]);

  return (
    <div className="space-y-4">
      {/* Add Stock Batch Bar */}
      <div className="glass-card rounded-2xl p-4">
        <div className="text-xs font-semibold text-sky-300 uppercase tracking-wider mb-3 flex items-center gap-2">
          <PlusCircle className="w-4 h-4" /> Register New Medicine Batch (Live Simulation)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <select
            value={newFac}
            onChange={(e) => setNewFac(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          >
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.shortName}
              </option>
            ))}
          </select>
          <select
            value={newMed}
            onChange={(e) => setNewMed(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          >
            {medicines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name.split(' (')[0]}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            value={newQty}
            onChange={(e) => setNewQty(Math.max(1, Number(e.target.value)))}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            placeholder="Quantity"
          />
          <input
            type="date"
            value={newExpiry}
            onChange={(e) => setNewExpiry(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <button
            onClick={() => onAddBatch(newFac, newMed, newQty, newExpiry)}
            className="bg-sky-600 hover:bg-sky-500 text-white rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Add Batch
          </button>
        </div>
      </div>

      {/* Filter & Batch Table */}
      <div className="glass-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold text-white">Batch-Level FEFO Inventory & Expiry Intelligence</h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search medicine, batch..."
                className="bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <select
              value={facFilter}
              onChange={(e) => setFacFilter(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
            >
              <option value="all">All Facilities</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700/60">
                <th className="pb-2.5">Batch</th>
                <th className="pb-2.5">Medicine</th>
                <th className="pb-2.5">Facility</th>
                <th className="pb-2.5">Qty</th>
                <th className="pb-2.5">Expiry Date</th>
                <th className="pb-2.5">At-Risk Wastage</th>
                <th className="pb-2.5">Status</th>
                <th className="pb-2.5">AI Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map((r) => {
                const med = medMap.get(r.medicineId);
                const fac = facMap.get(r.facilityId);
                return (
                  <tr key={r.batchId} className="hover:bg-slate-800/30">
                    <td className="py-2.5 font-mono text-sky-300">{r.batchNumber}</td>
                    <td className="py-2.5 font-medium text-white flex items-center gap-1.5">
                      {med?.name.split(' (')[0]}
                      {med?.coldChainRequired && <Snowflake className="w-3.5 h-3.5 text-cyan-400" />}
                    </td>
                    <td className="py-2.5 text-slate-300">{fac?.shortName}</td>
                    <td className="py-2.5 font-semibold text-white">{r.quantity}</td>
                    <td className="py-2.5 text-slate-300">
                      {r.expiryDate} <span className="text-slate-500">({r.daysUntilExpiry}d)</span>
                    </td>
                    <td className="py-2.5">
                      {r.atRiskWastageUnits > 0 ? (
                        <span className="text-amber-300 font-semibold">
                          {r.atRiskWastageUnits} units (${r.atRiskValueUsd})
                        </span>
                      ) : (
                        <span className="text-slate-500">0 units</span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          r.riskLevel === 'Critical'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : r.riskLevel === 'Expiring Soon'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {r.riskLevel}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-300 max-w-xs">{r.recommendedAction}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. PREDICTIONS VIEW                                                        */
/* -------------------------------------------------------------------------- */
export const PredictionsView: React.FC<{
  snapshot: IntelligenceSnapshot;
  facilities: Facility[];
  medicines: Medicine[];
}> = ({ snapshot, facilities, medicines }) => {
  const facMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Predictive Stockout Intelligence</h3>
          <p className="text-xs text-slate-400">
            OLS linear trend regression + 7-day weighted demand forecasting across all facility-medicine pairs
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700/60">
              <th className="pb-2.5">Facility</th>
              <th className="pb-2.5">Medicine</th>
              <th className="pb-2.5">Current Stock</th>
              <th className="pb-2.5">7d Trend</th>
              <th className="pb-2.5">Forecast Demand</th>
              <th className="pb-2.5">Days Until Stockout</th>
              <th className="pb-2.5">Est. Stockout Date</th>
              <th className="pb-2.5 text-right">Risk</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {snapshot.predictions.map((p) => {
              const fac = facMap.get(p.facilityId);
              const med = medMap.get(p.medicineId);
              return (
                <tr key={`${p.facilityId}-${p.medicineId}`} className="hover:bg-slate-800/30">
                  <td className="py-2.5 font-medium text-white">{fac?.shortName}</td>
                  <td className="py-2.5 text-slate-200">{med?.name.split(' (')[0]}</td>
                  <td className="py-2.5 font-semibold text-white">
                    {p.currentStock} {med?.unit}
                  </td>
                  <td className="py-2.5">
                    <span className={p.trendPercent > 5 ? 'text-rose-400' : 'text-slate-300'}>
                      {p.trendPercent >= 0 ? '+' : ''}
                      {p.trendPercent}%
                    </span>
                  </td>
                  <td className="py-2.5 text-sky-300">{p.forecastedDailyDemand} / day</td>
                  <td className="py-2.5 font-bold">
                    <span
                      className={
                        p.riskLevel === 'Critical'
                          ? 'text-rose-400'
                          : p.riskLevel === 'Warning'
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                      }
                    >
                      {p.daysUntilStockout} days
                    </span>
                  </td>
                  <td className="py-2.5 text-slate-300">{p.stockoutDate ?? '—'}</td>
                  <td className="py-2.5 text-right">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        p.riskLevel === 'Critical'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : p.riskLevel === 'Warning'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {p.riskLevel}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. REDISTRIBUTION VIEW                                                     */
/* -------------------------------------------------------------------------- */
export const RedistributionView: React.FC<{
  snapshot: IntelligenceSnapshot;
  facilities: Facility[];
  medicines: Medicine[];
  auditLog: AuditLogEntry[];
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}> = ({ snapshot, facilities, medicines, auditLog, onApprove, onReject }) => {
  const facMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Smart Resource Redistribution Proposals</h3>
            <p className="text-xs text-slate-400">
              AI-optimized donor-recipient matching considering expiry rescue, distance, cold-chain, and safety buffers
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {snapshot.redistributionProposals.map((pr) => {
            const from = facMap.get(pr.fromFacilityId);
            const to = facMap.get(pr.toFacilityId);
            const med = medMap.get(pr.medicineId);
            return (
              <div key={pr.id} className="rounded-xl bg-slate-900/70 border border-sky-500/20 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    {med?.name.split(' (')[0]}
                    {med?.coldChainRequired && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 flex items-center gap-1">
                        <Snowflake className="w-3 h-3" /> Cold-Chain Verified
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] font-semibold text-sky-300">Priority {pr.priorityScore}/99</span>
                </div>

                <div className="flex items-center justify-between bg-slate-950/70 rounded-xl p-3 border border-slate-800">
                  <div>
                    <div className="text-xs font-semibold text-emerald-300">{from?.shortName}</div>
                    <div className="text-[11px] text-slate-400">
                      {pr.donorStockBefore} units → {pr.donorRemainingDays}d buffer left
                    </div>
                  </div>
                  <div className="flex flex-col items-center">
                    <ArrowRight className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold text-white">+{pr.quantity}</span>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-semibold text-rose-300">{to?.shortName}</div>
                    <div className="text-[11px] text-slate-400">
                      {pr.recipientDaysBefore}d → <span className="text-emerald-300">{pr.recipientDaysAfter}d</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-sky-400" /> {pr.distanceKm} km ({pr.estimatedTransitHours}h)
                  </span>
                  {pr.rescuedExpiryUnits > 0 && (
                    <span className="text-amber-300 font-medium">
                      Rescues {pr.rescuedExpiryUnits} expiring units
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{pr.rationale}</p>

                {pr.status === 'Recommended' ? (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => onApprove(pr.id)}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Approve & Execute
                    </button>
                    <button
                      onClick={() => onReject(pr.id)}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" /> Dismiss
                    </button>
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Status: {pr.status}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Audit Log */}
      {auditLog.length > 0 && (
        <div className="glass-card rounded-2xl p-4">
          <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
            Supply Chain Action Audit Log
          </h4>
          <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
            {auditLog.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between bg-slate-900/60 px-3 py-2 rounded-lg">
                <div>
                  <span className="font-semibold text-sky-300 mr-2">{entry.action}</span>
                  <span className="text-slate-300">{entry.details}</span>
                </div>
                <span className="text-[10px] text-slate-500">{entry.timestamp}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. PROCUREMENT VIEW                                                        */
/* -------------------------------------------------------------------------- */
export const ProcurementView: React.FC<{
  snapshot: IntelligenceSnapshot;
  facilities: Facility[];
  medicines: Medicine[];
  onOrder: (id: string) => void;
}> = ({ snapshot, facilities, medicines, onOrder }) => {
  const facMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Intelligent Procurement Planning</h3>
          <p className="text-xs text-slate-400">
            Dynamic Reorder Points (ROP) & order quantities net of incoming redistribution transfers
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700/60">
              <th className="pb-2.5">Facility</th>
              <th className="pb-2.5">Medicine</th>
              <th className="pb-2.5">Stock (+Incoming)</th>
              <th className="pb-2.5">Reorder Point</th>
              <th className="pb-2.5">Recommended Qty</th>
              <th className="pb-2.5">Lead Time</th>
              <th className="pb-2.5">Est. Cost</th>
              <th className="pb-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {snapshot.procurementRecommendations.map((po) => {
              const fac = facMap.get(po.facilityId);
              const med = medMap.get(po.medicineId);
              return (
                <tr key={po.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 font-medium text-white">{fac?.shortName}</td>
                  <td className="py-2.5 text-slate-200">{med?.name.split(' (')[0]}</td>
                  <td className="py-2.5">
                    {po.currentStock}
                    {po.incomingTransferUnits > 0 && (
                      <span className="text-emerald-400 ml-1">(+{po.incomingTransferUnits})</span>
                    )}
                  </td>
                  <td className="py-2.5 text-slate-300">{po.reorderPoint}</td>
                  <td className="py-2.5 font-bold text-sky-300">
                    {po.recommendedOrderQty} {med?.unit}
                  </td>
                  <td className="py-2.5 text-slate-300">
                    {po.leadTimeDays}d (Order in {po.orderByDays}d)
                  </td>
                  <td className="py-2.5 text-white">${po.estimatedCostUsd.toLocaleString()}</td>
                  <td className="py-2.5 text-right">
                    {po.status === 'Pending' ? (
                      <button
                        onClick={() => onOrder(po.id)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" /> Issue PO
                      </button>
                    ) : (
                      <span className="text-emerald-400 font-semibold">Ordered ✓</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. REPORTS VIEW                                                            */
/* -------------------------------------------------------------------------- */
export const ReportsView: React.FC<{
  snapshot: IntelligenceSnapshot;
  onDownloadReport: () => void;
}> = ({ snapshot, onDownloadReport }) => {
  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-white">Executive Supply Intelligence Report</h3>
          <p className="text-xs text-slate-400 mt-1">
            Full analytical export of stockout forecasts, expiry wastage prevention, and transfer plans
          </p>
        </div>
        <button
          onClick={onDownloadReport}
          className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4" /> Export JSON Intelligence Report
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Stockout Risk Reduction</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            ↓ {snapshot.impactMetrics.stockoutRiskReductionPct}%
          </div>
          <p className="text-xs text-slate-300 mt-2">
            Proactive inter-facility transfers resolve {snapshot.redistributionProposals.length} predicted shortage
            events before stock reaches zero.
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Medicine Waste Reduction</div>
          <div className="text-2xl font-bold text-sky-400 mt-1">
            ↓ {snapshot.impactMetrics.medicineWasteReductionPct}%
          </div>
          <p className="text-xs text-slate-300 mt-2">
            FEFO-guided redistribution shifts slow-moving batches approaching expiry to high-demand facilities.
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Estimated Cost Savings</div>
          <div className="text-2xl font-bold text-cyan-300 mt-1">
            ${snapshot.impactMetrics.estimatedSavingsUsd.toLocaleString()}
          </div>
          <p className="text-xs text-slate-300 mt-2">
            Combined value of rescued expiring stock and avoided emergency spot-procurement fees.
          </p>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. SETTINGS VIEW                                                           */
/* -------------------------------------------------------------------------- */
export const SettingsView: React.FC<{
  settings: EngineSettings;
  onUpdate: (next: EngineSettings) => void;
  onReset: () => void;
}> = ({ settings, onUpdate, onReset }) => {
  return (
    <div className="glass-card rounded-2xl p-6 max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-white">AI Engine & Simulation Parameters</h3>
          <p className="text-xs text-slate-400">Tune risk horizons, safety buffers, and demand surge multipliers</p>
        </div>
        <button
          onClick={onReset}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
        >
          Reset Defaults
        </button>
      </div>

      <div className="space-y-4 text-xs">
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-slate-300">Demand Surge Multiplier (What-If Simulation)</span>
            <span className="font-bold text-sky-300">{Math.round(settings.demandMultiplier * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.6"
            max="2.0"
            step="0.1"
            value={settings.demandMultiplier}
            onChange={(e) => onUpdate({ ...settings, demandMultiplier: Number(e.target.value) })}
            className="w-full accent-sky-500"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <span className="text-slate-300">Stockout Warning Threshold (Days)</span>
            <span className="font-bold text-rose-300">{settings.stockoutWarningDays} days</span>
          </div>
          <input
            type="range"
            min="3"
            max="14"
            step="1"
            value={settings.stockoutWarningDays}
            onChange={(e) => onUpdate({ ...settings, stockoutWarningDays: Number(e.target.value) })}
            className="w-full accent-rose-500"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <span className="text-slate-300">Expiry Warning Horizon (Days)</span>
            <span className="font-bold text-amber-300">{settings.expiryWarningDays} days</span>
          </div>
          <input
            type="range"
            min="14"
            max="60"
            step="1"
            value={settings.expiryWarningDays}
            onChange={(e) => onUpdate({ ...settings, expiryWarningDays: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>

        <div>
          <div className="flex justify-between mb-1">
            <span className="text-slate-300">Safety Stock Buffer (Days)</span>
            <span className="font-bold text-emerald-300">{settings.safetyStockDays} days</span>
          </div>
          <input
            type="range"
            min="2"
            max="12"
            step="1"
            value={settings.safetyStockDays}
            onChange={(e) => onUpdate({ ...settings, safetyStockDays: Number(e.target.value) })}
            className="w-full accent-emerald-500"
          />
        </div>
      </div>

      <div className="rounded-xl bg-amber-950/30 border border-amber-500/25 p-3 flex items-start gap-2.5 text-xs text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
        <span>
          All AI predictions, FEFO expiry alerts, redistribution routes, and procurement orders recalculate
          instantly when parameters change.
        </span>
      </div>
    </div>
  );
};
