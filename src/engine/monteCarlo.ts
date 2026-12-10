import type {
  Facility,
  IntelligenceSnapshot,
  Medicine,
  StockoutPrediction,
} from './types';

export interface MonteCarloResult {
  facilityId: string;
  medicineId: string;
  stockoutProbability7dPct: number;
  stockoutProbability14dPct: number;
  p5DaysToStockout: number;
  p50DaysToStockout: number;
  p95DaysToStockout: number;
}

export interface DigitalTwinComparison {
  horizonDays: number;
  reactive: {
    stockoutEvents: number;
    unmetUnits: number;
    expiredUnits: number;
    wastageCostUsd: number;
    serviceLevelPct: number;
  };
  proactiveAI: {
    stockoutEvents: number;
    unmetUnits: number;
    expiredUnits: number;
    wastageCostUsd: number;
    serviceLevelPct: number;
  };
  netSavingsUsd: number;
  serviceLevelGainPct: number;
}

/** Deterministic PRNG (Mulberry32) so Monte Carlo results are reproducible in tests & UI */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-Muller transform for standard normal samples */
function sampleNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Runs N=400 stochastic daily demand simulations per facility-medicine pair
 * to quantify probabilistic stockout risk (7d & 14d) and P5/P50/P95 days-to-stockout.
 */
export function runMonteCarloRisk(
  predictions: StockoutPrediction[],
  iterations = 400
): MonteCarloResult[] {
  const results: MonteCarloResult[] = [];

  for (let idx = 0; idx < predictions.length; idx++) {
    const pred = predictions[idx];
    const rng = createSeededRng(1009 + idx * 97);
    const stockoutDays: number[] = [];
    let hit7d = 0;
    let hit14d = 0;

    for (let iter = 0; iter < iterations; iter++) {
      let stock = pred.currentStock;
      let depletedDay = 31;
      for (let day = 1; day <= 30; day++) {
        const demand = Math.max(0.1, pred.forecastedDailyDemand + sampleNormal(rng) * pred.demandStdDev);
        stock -= demand;
        if (stock <= 0) {
          depletedDay = day;
          break;
        }
      }
      if (depletedDay <= 7) hit7d++;
      if (depletedDay <= 14) hit14d++;
      stockoutDays.push(depletedDay);
    }

    stockoutDays.sort((a, b) => a - b);
    results.push({
      facilityId: pred.facilityId,
      medicineId: pred.medicineId,
      stockoutProbability7dPct: +((hit7d / iterations) * 100).toFixed(1),
      stockoutProbability14dPct: +((hit14d / iterations) * 100).toFixed(1),
      p5DaysToStockout: stockoutDays[Math.floor(iterations * 0.05)],
      p50DaysToStockout: stockoutDays[Math.floor(iterations * 0.5)],
      p95DaysToStockout: stockoutDays[Math.floor(iterations * 0.95)],
    });
  }

  return results;
}

/**
 * Computes a 14-day Digital Twin counterfactual comparing Reactive (no AI)
 * vs. Proactive MedSupply AI (with FEFO redistribution & early procurement).
 */
export function computeDigitalTwinComparison(
  snapshot: IntelligenceSnapshot,
  medicines: Medicine[],
  horizonDays = 14
): DigitalTwinComparison {
  const medMap = new Map(medicines.map((m) => [m.id, m]));

  let reactiveStockouts = 0;
  let reactiveUnmet = 0;
  let totalDemand14d = 0;

  let aiStockouts = 0;
  let aiUnmet = 0;

  for (const pred of snapshot.predictions) {
    const demand = pred.forecastedDailyDemand * horizonDays;
    totalDemand14d += demand;

    // Reactive: only current stock available until emergency order arrives after leadTime
    if (pred.currentStock < demand) {
      reactiveStockouts++;
      reactiveUnmet += Math.max(0, demand - pred.currentStock);
    }

    // Proactive AI: current stock + incoming redistribution transfers
    const incoming = snapshot.redistributionProposals
      .filter((r) => r.toFacilityId === pred.facilityId && r.medicineId === pred.medicineId && r.status !== 'Rejected')
      .reduce((s, r) => s + r.quantity, 0);

    const effective = pred.currentStock + incoming;
    if (effective < demand) {
      aiStockouts++;
      aiUnmet += Math.max(0, demand - effective);
    }
  }

  const reactiveExpired = snapshot.expiryAlerts.reduce((s, e) => s + e.atRiskWastageUnits, 0);
  const reactiveWastageCost = snapshot.expiryAlerts.reduce((s, e) => s + e.atRiskValueUsd, 0);

  const rescuedUnits = snapshot.redistributionProposals
    .filter((r) => r.status !== 'Rejected')
    .reduce((s, r) => s + r.rescuedExpiryUnits, 0);
  const rescuedValue = snapshot.redistributionProposals
    .filter((r) => r.status !== 'Rejected')
    .reduce((s, r) => s + r.rescuedExpiryUnits * (medMap.get(r.medicineId)?.unitCostUsd ?? 15), 0);

  const aiExpired = Math.max(0, reactiveExpired - rescuedUnits);
  const aiWastageCost = Math.max(0, +(reactiveWastageCost - rescuedValue).toFixed(2));

  const reactiveService =
    totalDemand14d > 0 ? +Math.max(0, ((totalDemand14d - reactiveUnmet) / totalDemand14d) * 100).toFixed(1) : 100;
  const aiService =
    totalDemand14d > 0 ? +Math.max(0, ((totalDemand14d - aiUnmet) / totalDemand14d) * 100).toFixed(1) : 100;

  return {
    horizonDays,
    reactive: {
      stockoutEvents: reactiveStockouts,
      unmetUnits: Math.round(reactiveUnmet),
      expiredUnits: reactiveExpired,
      wastageCostUsd: Math.round(reactiveWastageCost),
      serviceLevelPct: reactiveService,
    },
    proactiveAI: {
      stockoutEvents: aiStockouts,
      unmetUnits: Math.round(aiUnmet),
      expiredUnits: aiExpired,
      wastageCostUsd: Math.round(aiWastageCost),
      serviceLevelPct: aiService,
    },
    netSavingsUsd: Math.round(rescuedValue + Math.max(0, reactiveUnmet - aiUnmet) * 18),
    serviceLevelGainPct: +(aiService - reactiveService).toFixed(1),
  };
}

export interface CopilotResponse {
  answer: string;
  highlights: string[];
  actionProposalId?: string;
}

/**
 * Answers natural-language supply chain questions directly from live intelligence state.
 */
export function answerCopilotQuery(
  query: string,
  snapshot: IntelligenceSnapshot,
  monteCarlo: MonteCarloResult[],
  facilities: Facility[],
  medicines: Medicine[]
): CopilotResponse {
  // Sanitize and bound user query length
  const sanitized = query.replace(/[<>]/g, '').trim().slice(0, 200);
  const q = sanitized.toLowerCase();
  const facMap = new Map(facilities.map((f) => [f.id, f]));
  const medMap = new Map(medicines.map((m) => [m.id, m]));

  if (q.includes('expir') || q.includes('waste') || q.includes('wastage')) {
    const risky = snapshot.expiryAlerts.filter((e) => e.atRiskWastageUnits > 0).slice(0, 3);
    if (risky.length === 0) {
      return {
        answer: 'No batches are currently projected to expire before local consumption.',
        highlights: ['All active batches are within safe FEFO consumption windows.'],
      };
    }
    return {
      answer: `Found ${risky.length} high-priority expiring batch(es) that will not be consumed locally in time.`,
      highlights: risky.map(
        (e) =>
          `${medMap.get(e.medicineId)?.name.split(' (')[0]} at ${facMap.get(e.facilityId)?.shortName}: ${e.atRiskWastageUnits} units ($${e.atRiskValueUsd}) expire in ${e.daysUntilExpiry}d.`
      ),
      actionProposalId: snapshot.redistributionProposals.find((p) => p.rescuedExpiryUnits > 0 && p.status === 'Recommended')?.id,
    };
  }

  if (q.includes('transfer') || q.includes('redistribut') || q.includes('move')) {
    const top = snapshot.redistributionProposals.find((p) => p.status === 'Recommended');
    if (!top) {
      return {
        answer: 'All recommended inter-facility transfers have already been executed or dismissed.',
        highlights: ['Network inventory is currently balanced across facilities.'],
      };
    }
    return {
      answer: top.rationale,
      highlights: [
        `Route: ${facMap.get(top.fromFacilityId)?.shortName} → ${facMap.get(top.toFacilityId)?.shortName} (${top.distanceKm} km, ${top.estimatedTransitHours}h)`,
        `Recipient coverage improves from ${top.recipientDaysBefore}d to ${top.recipientDaysAfter}d`,
      ],
      actionProposalId: top.id,
    };
  }

  // Default: Stockout & Monte Carlo risk summary
  const topPred = snapshot.predictions[0];
  if (!topPred) {
    return {
      answer: 'No active inventory predictions available.',
      highlights: [],
    };
  }
  const mc = monteCarlo.find((m) => m.facilityId === topPred.facilityId && m.medicineId === topPred.medicineId);
  const facName = facMap.get(topPred.facilityId)?.shortName ?? topPred.facilityId;
  const medName = medMap.get(topPred.medicineId)?.name.split(' (')[0] ?? topPred.medicineId;
  const matchingProp = snapshot.redistributionProposals.find(
    (p) => p.toFacilityId === topPred.facilityId && p.medicineId === topPred.medicineId && p.status === 'Recommended'
  );

  return {
    answer: `Highest risk: ${medName} at ${facName} has ${topPred.currentStock} units left (~${topPred.daysUntilStockout} days at ${topPred.forecastedDailyDemand}/day, ${topPred.trendPercent >= 0 ? '+' : ''}${topPred.trendPercent}% 7d trend).`,
    highlights: [
      mc
        ? `Monte Carlo (400 runs): ${mc.stockoutProbability7dPct}% chance of stockout within 7 days (P5–P95: ${mc.p5DaysToStockout}–${mc.p95DaysToStockout}d).`
        : `Estimated stockout date: ${topPred.stockoutDate ?? 'N/A'}`,
      matchingProp
        ? `Recommended fix: Transfer ${matchingProp.quantity} units from ${facMap.get(matchingProp.fromFacilityId)?.shortName}.`
        : `Recommended fix: Issue emergency procurement order.`,
    ],
    actionProposalId: matchingProp?.id,
  };
}
