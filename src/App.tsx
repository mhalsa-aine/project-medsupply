import { useMemo, useState } from 'react';
import { Cpu, Flame, RotateCcw } from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { InsightModal } from './components/InsightModal';
import { Sidebar, type NavTab } from './components/Sidebar';
import {
  InventoryView,
  PredictionsView,
  ProcurementView,
  RedistributionView,
  ReportsView,
  SettingsView,
} from './components/SubViews';
import { DEFAULT_SETTINGS, getScenarioDataset } from './engine/data';
import { computeIntelligenceSnapshot } from './engine/intelligence';
import type {
  AIDecisionInsight,
  AuditLogEntry,
  EngineSettings,
  InventoryBatch,
  ScenarioId,
} from './engine/types';

export default function App() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('regional');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [settings, setSettings] = useState<EngineSettings>(DEFAULT_SETTINGS);

  const initialDataset = useMemo(() => getScenarioDataset(scenarioId), [scenarioId]);
  const [batches, setBatches] = useState<InventoryBatch[]>(initialDataset.batches);
  const [proposalStatuses, setProposalStatuses] = useState<Map<string, 'Approved' | 'Rejected'>>(
    () => new Map()
  );
  const [orderedProcurements, setOrderedProcurements] = useState<Set<string>>(() => new Set());
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [selectedInsight, setSelectedInsight] = useState<AIDecisionInsight | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleSwitchScenario = (nextId: ScenarioId) => {
    const nextData = getScenarioDataset(nextId);
    setScenarioId(nextId);
    setBatches(nextData.batches);
    setProposalStatuses(new Map());
    setOrderedProcurements(new Set());
    setAuditLog([]);
    showToast(`Loaded ${nextData.label}`);
  };

  const handleReset = () => {
    const fresh = getScenarioDataset(scenarioId);
    setBatches(fresh.batches);
    setSettings(DEFAULT_SETTINGS);
    setProposalStatuses(new Map());
    setOrderedProcurements(new Set());
    setAuditLog([]);
    showToast('Simulation reset to baseline');
  };

  const snapshot = useMemo(
    () =>
      computeIntelligenceSnapshot(
        initialDataset.facilities,
        initialDataset.medicines,
        batches,
        initialDataset.consumption,
        settings,
        proposalStatuses,
        orderedProcurements
      ),
    [initialDataset, batches, settings, proposalStatuses, orderedProcurements]
  );

  const handleApproveTransfer = (proposalId: string) => {
    const prop = snapshot.redistributionProposals.find((p) => p.id === proposalId);
    if (!prop || prop.status !== 'Recommended') return;

    // Move units from donor batch(es) FEFO to recipient facility
    setBatches((prev) => {
      let remainingToMove = prop.quantity;
      const updated = prev.map((b) => ({ ...b }));
      const donorBatches = updated
        .filter((b) => b.facilityId === prop.fromFacilityId && b.medicineId === prop.medicineId && b.quantity > 0)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

      for (const db of donorBatches) {
        if (remainingToMove <= 0) break;
        const take = Math.min(db.quantity, remainingToMove);
        db.quantity -= take;
        remainingToMove -= take;
        updated.push({
          id: `tr-batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          facilityId: prop.toFacilityId,
          medicineId: prop.medicineId,
          batchNumber: `${db.batchNumber}-TR`,
          quantity: take,
          expiryDate: db.expiryDate,
        });
      }
      return updated.filter((b) => b.quantity > 0);
    });

    setProposalStatuses((prev) => new Map(prev).set(proposalId, 'Approved'));

    const fromName = initialDataset.facilities.find((f) => f.id === prop.fromFacilityId)?.shortName;
    const toName = initialDataset.facilities.find((f) => f.id === prop.toFacilityId)?.shortName;
    const medName = initialDataset.medicines.find((m) => m.id === prop.medicineId)?.name.split(' (')[0];

    setAuditLog((prev) => [
      {
        id: `log-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        action: 'TRANSFER EXECUTED',
        details: `${prop.quantity} units of ${medName} moved from ${fromName} → ${toName}`,
        type: 'transfer',
      },
      ...prev,
    ]);
    showToast(`Transfer executed: +${prop.quantity} ${medName} → ${toName}`);
  };

  const handleRejectTransfer = (proposalId: string) => {
    setProposalStatuses((prev) => new Map(prev).set(proposalId, 'Rejected'));
    showToast('Transfer proposal dismissed');
  };

  const handleOrderProcurement = (procId: string) => {
    const po = snapshot.procurementRecommendations.find((p) => p.id === procId);
    if (!po) return;
    setOrderedProcurements((prev) => new Set(prev).add(procId));
    const facName = initialDataset.facilities.find((f) => f.id === po.facilityId)?.shortName;
    const medName = initialDataset.medicines.find((m) => m.id === po.medicineId)?.name.split(' (')[0];
    setAuditLog((prev) => [
      {
        id: `log-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        action: 'PO ISSUED',
        details: `Ordered ${po.recommendedOrderQty} units of ${medName} for ${facName} ($${po.estimatedCostUsd})`,
        type: 'procurement',
      },
      ...prev,
    ]);
    showToast(`Purchase Order issued for ${medName} (${facName})`);
  };

  const handleAddBatch = (facilityId: string, medicineId: string, quantity: number, expiryDate: string) => {
    const validFac = initialDataset.facilities.some((f) => f.id === facilityId);
    const validMed = initialDataset.medicines.some((m) => m.id === medicineId);
    if (!validFac || !validMed) return;

    const safeQty = Math.min(100_000, Math.max(1, Math.round(Number.isFinite(quantity) ? quantity : 1)));
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(expiryDate) ? expiryDate : '2027-02-15';

    const newBatch: InventoryBatch = {
      id: `manual-${Date.now()}`,
      facilityId,
      medicineId,
      batchNumber: `NEW-${Math.floor(100 + Math.random() * 900)}`,
      quantity: safeQty,
      expiryDate: safeDate,
    };
    setBatches((prev) => [...prev, newBatch]);
    showToast(`Added ${safeQty} units (exp ${safeDate})`);
  };

  const handleDownloadReport = () => {
    const blob = new Blob([JSON.stringify({ scenarioId, settings, snapshot }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medsupply-intelligence-${scenarioId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Intelligence report exported');
  };

  const isSurgeActive = settings.demandMultiplier > 1.05;

  return (
    <div className="min-h-screen flex bg-[#060b16] text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        badges={{
          predictions: snapshot.kpis.atRiskOfStockoutCount,
          redistribution: snapshot.kpis.suggestedTransfersCount,
          procurement: snapshot.kpis.pendingOrdersCount,
        }}
      />

      <main className="flex-1 min-w-0 p-5 lg:p-6 overflow-y-auto space-y-5">
        {/* Hero Header */}
        <header className="glass-card rounded-2xl p-5 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-sky-500/10 via-transparent to-cyan-500/10 pointer-events-none" />
          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-white">
                The Last-Mile <span className="text-sky-400">Healthcare Crisis</span>
              </h1>
              <p className="text-sm font-medium text-sky-300 mt-0.5">
                Preventing Essential Medicine Stockouts Before They Happen
              </p>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                An AI-powered platform to predict shortages, identify expiring surplus, and intelligently redistribute
                medicine across healthcare facilities.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Scenario Switcher */}
              <div className="flex items-center bg-slate-900/90 border border-sky-500/25 rounded-xl p-1">
                <button
                  onClick={() => handleSwitchScenario('reference')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    scenarioId === 'reference'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Reference Case (A/B/C)
                </button>
                <button
                  onClick={() => handleSwitchScenario('regional')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    scenarioId === 'regional'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Regional Network (24 Meds)
                </button>
              </div>

              {/* Surge Toggle */}
              <button
                onClick={() =>
                  setSettings((s) => ({
                    ...s,
                    demandMultiplier: isSurgeActive ? 1.0 : 1.4,
                  }))
                }
                className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSurgeActive
                    ? 'bg-rose-600/90 border-rose-400 text-white'
                    : 'bg-slate-900/80 border-sky-500/25 text-slate-200 hover:border-rose-400/50'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                {isSurgeActive ? 'Surge +40% Active' : 'Simulate +40% Surge'}
              </button>

              {/* Reset */}
              <button
                onClick={handleReset}
                title="Reset Demo"
                className="p-2 rounded-xl bg-slate-900/80 border border-sky-500/25 text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* AI Powered Badge */}
              <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-sky-400/30">
                <Cpu className="w-4 h-4 text-sky-400" />
                <div className="leading-tight">
                  <div className="text-[11px] font-bold text-white">AI-Powered</div>
                  <div className="text-[9px] text-sky-300">Supply Chain Intelligence</div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Active View */}
        {activeTab === 'dashboard' && (
          <DashboardView
            snapshot={snapshot}
            facilities={initialDataset.facilities}
            medicines={initialDataset.medicines}
            batches={batches}
            onApproveTransfer={handleApproveTransfer}
            onNavigate={setActiveTab}
            onInspectInsight={setSelectedInsight}
          />
        )}
        {activeTab === 'inventory' && (
          <InventoryView
            snapshot={snapshot}
            facilities={initialDataset.facilities}
            medicines={initialDataset.medicines}
            onAddBatch={handleAddBatch}
          />
        )}
        {activeTab === 'predictions' && (
          <PredictionsView
            snapshot={snapshot}
            facilities={initialDataset.facilities}
            medicines={initialDataset.medicines}
          />
        )}
        {activeTab === 'redistribution' && (
          <RedistributionView
            snapshot={snapshot}
            facilities={initialDataset.facilities}
            medicines={initialDataset.medicines}
            auditLog={auditLog}
            onApprove={handleApproveTransfer}
            onReject={handleRejectTransfer}
          />
        )}
        {activeTab === 'procurement' && (
          <ProcurementView
            snapshot={snapshot}
            facilities={initialDataset.facilities}
            medicines={initialDataset.medicines}
            onOrder={handleOrderProcurement}
          />
        )}
        {activeTab === 'reports' && (
          <ReportsView snapshot={snapshot} onDownloadReport={handleDownloadReport} />
        )}
        {activeTab === 'settings' && (
          <SettingsView settings={settings} onUpdate={setSettings} onReset={handleReset} />
        )}
      </main>

      {/* Explainable AI Modal */}
      <InsightModal
        insight={selectedInsight}
        onClose={() => setSelectedInsight(null)}
        onExecuteTransfer={handleApproveTransfer}
        onOrderProcurement={handleOrderProcurement}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-xl border border-emerald-400/40"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
