import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, getScenarioDataset } from '../data';
import {
  analyzeExpiry,
  computeIntelligenceSnapshot,
  optimizeRedistribution,
  planProcurement,
  predictStockouts,
} from '../intelligence';
import {
  answerCopilotQuery,
  computeDigitalTwinComparison,
  runMonteCarloRisk,
} from '../monteCarlo';

describe('Project MedSupply AI Intelligence Engine', () => {
  it('predicts Facility A Medicine X stockout in ~4 days in the reference scenario', () => {
    const data = getScenarioDataset('reference');
    const preds = predictStockouts(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      DEFAULT_SETTINGS
    );

    const facAMedX = preds.find((p) => p.facilityId === 'fac-a' && p.medicineId === 'med-x');
    expect(facAMedX).toBeDefined();
    expect(facAMedX!.currentStock).toBe(5);
    expect(facAMedX!.daysUntilStockout).toBeLessThanOrEqual(4.5);
    expect(facAMedX!.riskLevel).toBe('Critical');
  });

  it('detects expiring surplus at Facility B for Medicine X before local consumption', () => {
    const data = getScenarioDataset('reference');
    const preds = predictStockouts(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      DEFAULT_SETTINGS
    );
    const expiry = analyzeExpiry(data.medicines, data.batches, preds, DEFAULT_SETTINGS);

    const facBBatch = expiry.find((e) => e.batchId === 'b-bx1');
    expect(facBBatch).toBeDefined();
    expect(facBBatch!.atRiskWastageUnits).toBeGreaterThan(20);
    expect(facBBatch!.riskLevel).not.toBe('Healthy');
  });

  it('recommends transferring Medicine X from Facility B to Facility A and rescues expiry', () => {
    const data = getScenarioDataset('reference');
    const snapshot = computeIntelligenceSnapshot(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      DEFAULT_SETTINGS
    );

    const transfer = snapshot.redistributionProposals.find(
      (r) => r.medicineId === 'med-x' && r.fromFacilityId === 'fac-b' && r.toFacilityId === 'fac-a'
    );
    expect(transfer).toBeDefined();
    expect(transfer!.quantity).toBeGreaterThanOrEqual(10);
    expect(transfer!.rescuedExpiryUnits).toBeGreaterThan(0);
    expect(transfer!.recipientDaysAfter).toBeGreaterThan(transfer!.recipientDaysBefore);
  });

  it('respects cold-chain constraints in regional network', () => {
    const data = getScenarioDataset('regional');
    const preds = predictStockouts(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      DEFAULT_SETTINGS
    );
    const expiry = analyzeExpiry(data.medicines, data.batches, preds, DEFAULT_SETTINGS);
    const proposals = optimizeRedistribution(
      data.facilities,
      data.medicines,
      data.batches,
      preds,
      expiry,
      DEFAULT_SETTINGS
    );

    const facMap = new Map(data.facilities.map((f) => [f.id, f]));
    const medMap = new Map(data.medicines.map((m) => [m.id, m]));
    for (const p of proposals) {
      const med = medMap.get(p.medicineId)!;
      const toFac = facMap.get(p.toFacilityId)!;
      if (med.coldChainRequired) {
        expect(toFac.coldChainCapable).toBe(true);
      }
    }
  });

  it('generates procurement recommendations net of incoming transfers', () => {
    const data = getScenarioDataset('reference');
    const preds = predictStockouts(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      DEFAULT_SETTINGS
    );
    const expiry = analyzeExpiry(data.medicines, data.batches, preds, DEFAULT_SETTINGS);
    const proposals = optimizeRedistribution(
      data.facilities,
      data.medicines,
      data.batches,
      preds,
      expiry,
      DEFAULT_SETTINGS
    );
    const pos = planProcurement(data.facilities, data.medicines, preds, proposals, DEFAULT_SETTINGS);

    expect(pos.length).toBeGreaterThan(0);
    for (const po of pos) {
      expect(po.recommendedOrderQty).toBeGreaterThanOrEqual(10);
      expect(po.estimatedCostUsd).toBeGreaterThan(0);
    }
  });

  it('scales stockout urgency when demand surge multiplier increases', () => {
    const data = getScenarioDataset('reference');
    const baseline = computeIntelligenceSnapshot(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      DEFAULT_SETTINGS
    );
    const surge = computeIntelligenceSnapshot(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      { ...DEFAULT_SETTINGS, demandMultiplier: 1.5 }
    );

    const baseMedX = baseline.predictions.find((p) => p.facilityId === 'fac-a' && p.medicineId === 'med-x')!;
    const surgeMedX = surge.predictions.find((p) => p.facilityId === 'fac-a' && p.medicineId === 'med-x')!;
    expect(surgeMedX.daysUntilStockout).toBeLessThan(baseMedX.daysUntilStockout);
  });

  it('generates explainable AI insights covering stockout, redistribution, and procurement', () => {
    const data = getScenarioDataset('reference');
    const snapshot = computeIntelligenceSnapshot(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      DEFAULT_SETTINGS
    );

    expect(snapshot.insights.length).toBeGreaterThanOrEqual(3);
    for (const ins of snapshot.insights) {
      expect(ins.whyItOccurs.length).toBeGreaterThan(10);
      expect(ins.affectedFacilities.length).toBeGreaterThan(0);
      expect(ins.recommendedAction.length).toBeGreaterThan(5);
    }
  });

  it('handles empty inventory batches gracefully without NaN or crashes', () => {
    const data = getScenarioDataset('reference');
    const snapshot = computeIntelligenceSnapshot(
      data.facilities,
      data.medicines,
      [],
      data.consumption,
      DEFAULT_SETTINGS
    );

    expect(snapshot.kpis.totalUnitsInNetwork).toBe(0);
    expect(snapshot.redistributionProposals).toEqual([]);
    expect(snapshot.impactMetrics.patientCareContinuityPct).toBeGreaterThan(0);
  });

  it('computes Monte Carlo stockout probabilities and Digital Twin service-level gains', () => {
    const data = getScenarioDataset('reference');
    const snapshot = computeIntelligenceSnapshot(
      data.facilities,
      data.medicines,
      data.batches,
      data.consumption,
      DEFAULT_SETTINGS
    );

    const mc = runMonteCarloRisk(snapshot.predictions, 200);
    const facAMedX = mc.find((m) => m.facilityId === 'fac-a' && m.medicineId === 'med-x')!;
    expect(facAMedX.stockoutProbability7dPct).toBeGreaterThan(80);
    expect(facAMedX.p5DaysToStockout).toBeLessThanOrEqual(facAMedX.p95DaysToStockout);

    const twin = computeDigitalTwinComparison(snapshot, data.medicines);
    expect(twin.proactiveAI.serviceLevelPct).toBeGreaterThan(twin.reactive.serviceLevelPct);
    expect(twin.netSavingsUsd).toBeGreaterThan(0);

    const copilot = answerCopilotQuery('expiring', snapshot, mc, data.facilities, data.medicines);
    expect(copilot.highlights.length).toBeGreaterThan(0);

    const sanitized = answerCopilotQuery('<script>alert(1)</script> transfer', snapshot, mc, data.facilities, data.medicines);
    expect(sanitized.answer).not.toContain('<script>');
  });
});
