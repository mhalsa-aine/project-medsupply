import type {
  AIDecisionInsight,
  ConsumptionSeries,
  EngineSettings,
  ExpiryAlert,
  Facility,
  ForecastPoint,
  IntelligenceSnapshot,
  InventoryBatch,
  Medicine,
  ProcurementRecommendation,
  RedistributionProposal,
  RiskLevel,
  StockoutPrediction,
} from './types';

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.round(days));
  return d.toISOString().slice(0, 10);
}

function distanceKmBetween(a: Facility, b: Facility): number {
  const dx = (a.coords.x - b.coords.x) * 1.4;
  const dy = (a.coords.y - b.coords.y) * 1.1;
  return Math.max(8, Math.round(Math.hypot(dx, dy)));
}

/** Ordinary least squares linear regression slope on y[0..n-1] */
function computeLinearSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    num += dx * (values[i] - meanY);
    den += dx * dx;
  }
  return den === 0 ? 0 : num / den;
}

function computeStdDev(values: number[], mean: number): number {
  if (values.length < 2) return 0;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * 1. Predictive Stockout Intelligence
 * Uses 30-day historical consumption, 7-day weighted demand, and OLS trend regression
 * to forecast daily demand, days until stockout, and 14-day stock trajectory.
 */
export function predictStockouts(
  facilities: Facility[],
  medicines: Medicine[],
  batches: InventoryBatch[],
  consumption: ConsumptionSeries[],
  settings: EngineSettings
): StockoutPrediction[] {
  const predictions: StockoutPrediction[] = [];

  // Pre-index consumption and stock totals in O(N) for O(1) lookups
  const consumptionMap = new Map<string, ConsumptionSeries>();
  for (const c of consumption) {
    consumptionMap.set(`${c.facilityId}::${c.medicineId}`, c);
  }
  const stockMap = new Map<string, number>();
  for (const b of batches) {
    if (b.quantity <= 0) continue;
    const key = `${b.facilityId}::${b.medicineId}`;
    stockMap.set(key, (stockMap.get(key) ?? 0) + b.quantity);
  }

  for (const fac of facilities) {
    for (const med of medicines) {
      const key = `${fac.id}::${med.id}`;
      const series = consumptionMap.get(key);
      const currentStock = stockMap.get(key) ?? 0;

      if (!series && currentStock === 0) continue;

      const history = series?.dailyHistory ?? [1.0];
      const avg30 = history.reduce((s, v) => s + v, 0) / history.length;
      const recent7 = history.slice(-7);
      const recent7Avg = recent7.reduce((s, v) => s + v, 0) / recent7.length;
      const slope = computeLinearSlope(history);
      const stdDev = computeStdDev(history, avg30);

      // Blend recent 7-day average with forward trend projection, then apply simulation multiplier
      const rawForecast = Math.max(0.25, recent7Avg + Math.max(-0.3 * avg30, Math.min(0.4 * avg30, slope * 3)));
      const forecastedDailyDemand = +(rawForecast * settings.demandMultiplier).toFixed(2);
      const trendPercent = avg30 > 0 ? +(((recent7Avg - avg30) / avg30) * 100).toFixed(1) : 0;

      const daysUntilStockout =
        forecastedDailyDemand > 0 ? +(currentStock / forecastedDailyDemand).toFixed(1) : 999;

      let riskLevel: RiskLevel = 'Healthy';
      if (daysUntilStockout <= settings.stockoutWarningDays * 0.65 || daysUntilStockout <= 4.5) {
        riskLevel = 'Critical';
      } else if (daysUntilStockout <= settings.stockoutWarningDays) {
        riskLevel = 'Warning';
      }

      const projectedSeries: ForecastPoint[] = [];
      for (let day = 0; day <= settings.forecastHorizonDays; day++) {
        const expected = Math.max(0, +(currentStock - forecastedDailyDemand * day).toFixed(1));
        const uncertainty = 1.28 * stdDev * Math.sqrt(Math.max(0, day));
        projectedSeries.push({
          day,
          label: day === 0 ? 'Today' : `${day}d`,
          projectedStock: expected,
          lowerBound: Math.max(0, +(expected - uncertainty).toFixed(1)),
          upperBound: +(expected + uncertainty).toFixed(1),
        });
      }

      predictions.push({
        facilityId: fac.id,
        medicineId: med.id,
        currentStock,
        avgDailyDemand: +avg30.toFixed(2),
        recent7dAvg: +recent7Avg.toFixed(2),
        trendPercent,
        forecastedDailyDemand,
        demandStdDev: +stdDev.toFixed(2),
        daysUntilStockout,
        stockoutDate: daysUntilStockout < 365 ? addDaysIso(settings.referenceDate, daysUntilStockout) : null,
        riskLevel,
        projectedSeries,
      });
    }
  }

  return predictions.sort((a, b) => a.daysUntilStockout - b.daysUntilStockout);
}

/**
 * 2. Medicine Expiry Intelligence
 * Applies FEFO (First-Expired, First-Out) simulation per facility & medicine
 * to detect units that will expire before local consumption.
 */
export function analyzeExpiry(
  medicines: Medicine[],
  batches: InventoryBatch[],
  predictions: StockoutPrediction[],
  settings: EngineSettings
): ExpiryAlert[] {
  const alerts: ExpiryAlert[] = [];
  const medMap = new Map(medicines.map((m) => [m.id, m]));
  const predMap = new Map(predictions.map((p) => [`${p.facilityId}::${p.medicineId}`, p]));

  // Group batches by facility+medicine and sort FEFO
  const grouped = new Map<string, InventoryBatch[]>();
  for (const b of batches) {
    if (b.quantity <= 0) continue;
    const key = `${b.facilityId}::${b.medicineId}`;
    const list = grouped.get(key) ?? [];
    list.push(b);
    grouped.set(key, list);
  }

  for (const [key, groupBatches] of grouped) {
    groupBatches.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    let cumulativeDaysConsumed = 0;
    const pred = predMap.get(key);

    for (const batch of groupBatches) {
      const dailyDemand = pred?.forecastedDailyDemand ?? 1;
      const daysUntilExpiry = daysBetweenIso(settings.referenceDate, batch.expiryDate);
      const effectiveWindowDays = Math.max(0, daysUntilExpiry - cumulativeDaysConsumed);
      const projectedConsumed = Math.min(batch.quantity, Math.floor(effectiveWindowDays * dailyDemand));
      const atRiskWastageUnits = Math.max(0, batch.quantity - projectedConsumed);
      cumulativeDaysConsumed += batch.quantity / Math.max(0.25, dailyDemand);

      const med = medMap.get(batch.medicineId);
      const unitCost = med?.unitCostUsd ?? 10;
      const atRiskValueUsd = +(atRiskWastageUnits * unitCost).toFixed(2);

      let riskLevel: ExpiryAlert['riskLevel'] = 'Healthy';
      if (daysUntilExpiry <= 14 || (daysUntilExpiry <= settings.expiryWarningDays && atRiskWastageUnits > 0)) {
        riskLevel = daysUntilExpiry <= 14 || atRiskWastageUnits >= 20 ? 'Critical' : 'Expiring Soon';
      } else if (daysUntilExpiry <= settings.expiryWarningDays) {
        riskLevel = 'Expiring Soon';
      }

      let recommendedAction = 'Monitor normal FEFO dispensing.';
      if (atRiskWastageUnits > 0 && daysUntilExpiry <= settings.expiryWarningDays) {
        recommendedAction = `Redistribute ${atRiskWastageUnits} excess units to high-demand facilities before ${batch.expiryDate}.`;
      } else if (daysUntilExpiry <= settings.expiryWarningDays) {
        recommendedAction = 'Prioritize batch in FEFO dispensing queue.';
      }

      alerts.push({
        batchId: batch.id,
        facilityId: batch.facilityId,
        medicineId: batch.medicineId,
        batchNumber: batch.batchNumber,
        quantity: batch.quantity,
        expiryDate: batch.expiryDate,
        daysUntilExpiry,
        projectedConsumedBeforeExpiry: projectedConsumed,
        atRiskWastageUnits,
        atRiskValueUsd,
        riskLevel,
        recommendedAction,
      });
    }
  }

  return alerts.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
}

/**
 * 3. Smart Resource Redistribution Optimizer
 * Matches facilities facing predicted stockouts with donor facilities holding safe surplus
 * or expiring batches, honoring cold-chain and safety-stock constraints.
 */
export function optimizeRedistribution(
  facilities: Facility[],
  medicines: Medicine[],
  batches: InventoryBatch[],
  predictions: StockoutPrediction[],
  expiryAlerts: ExpiryAlert[],
  settings: EngineSettings,
  existingStatuses: Map<string, 'Approved' | 'Rejected'> = new Map()
): RedistributionProposal[] {
  const facMap = new Map(facilities.map((f) => [f.id, f]));
  const medMap = new Map(medicines.map((m) => [m.id, m]));
  const proposals: RedistributionProposal[] = [];

  // Track remaining donor capacity so we don't double-allocate the same surplus
  const donorReserved = new Map<string, number>();

  const needy = predictions
    .filter((p) => p.daysUntilStockout <= settings.stockoutWarningDays + 2)
    .sort((a, b) => a.daysUntilStockout - b.daysUntilStockout);

  for (const rec of needy) {
    const toFac = facMap.get(rec.facilityId);
    const med = medMap.get(rec.medicineId);
    if (!toFac || !med) continue;
    if (med.coldChainRequired && !toFac.coldChainCapable) continue;

    // Target enough stock to cover 14 days
    const desiredUnits = Math.max(5, Math.ceil(rec.forecastedDailyDemand * 14 - rec.currentStock));

    // Find candidate donors for the same medicine
    const donors = predictions
      .filter((d) => d.medicineId === rec.medicineId && d.facilityId !== rec.facilityId)
      .map((d) => {
        const fromFac = facMap.get(d.facilityId)!;
        const distKm = distanceKmBetween(fromFac, toFac);
        const minDonorKeep = Math.ceil(d.forecastedDailyDemand * (settings.safetyStockDays + 5));
        const alreadyReserved = donorReserved.get(`${d.facilityId}::${d.medicineId}`) ?? 0;
        const availableSurplus = Math.max(0, d.currentStock - minDonorKeep - alreadyReserved);

        const donorExpiring = expiryAlerts
          .filter((e) => e.facilityId === d.facilityId && e.medicineId === d.medicineId && e.atRiskWastageUnits > 0)
          .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

        const primaryBatch =
          donorExpiring[0]?.batchId ??
          batches
            .filter((b) => b.facilityId === d.facilityId && b.medicineId === d.medicineId && b.quantity > 0)
            .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0]?.id ??
          '';

        const expiryRescueBonus = donorExpiring.reduce((s, e) => s + e.atRiskWastageUnits, 0);
        return {
          pred: d,
          fromFac,
          distKm,
          availableSurplus,
          expiryRescueBonus,
          primaryBatch,
        };
      })
      .filter((c) => c.availableSurplus >= 5 && c.primaryBatch !== '')
      .sort((a, b) => {
        // Prefer donors with expiring stock, then larger surplus, then closer distance
        const scoreA = a.expiryRescueBonus * 3 + a.availableSurplus - a.distKm * 0.4;
        const scoreB = b.expiryRescueBonus * 3 + b.availableSurplus - b.distKm * 0.4;
        return scoreB - scoreA;
      });

    if (donors.length === 0) continue;

    const best = donors[0];
    const transferQty = Math.min(desiredUnits, best.availableSurplus);
    if (transferQty < 3) continue;

    const id = `tr-${rec.medicineId}-${best.fromFac.id}-${toFac.id}`;
    const status = existingStatuses.get(id) ?? 'Recommended';
    if (status !== 'Rejected') {
      donorReserved.set(
        `${best.fromFac.id}::${rec.medicineId}`,
        (donorReserved.get(`${best.fromFac.id}::${rec.medicineId}`) ?? 0) + transferQty
      );
    }

    const rescuedExpiryUnits = Math.min(transferQty, best.expiryRescueBonus);
    const recipientDaysAfter = +(
      (rec.currentStock + transferQty) /
      Math.max(0.25, rec.forecastedDailyDemand)
    ).toFixed(1);
    const donorRemainingDays = +(
      (best.pred.currentStock - transferQty) /
      Math.max(0.25, best.pred.forecastedDailyDemand)
    ).toFixed(1);

    const priorityScore = Math.min(
      99,
      Math.round(
        (10 / Math.max(0.5, rec.daysUntilStockout)) * 25 +
          (rescuedExpiryUnits > 0 ? 25 : 5) +
          Math.max(0, 20 - best.distKm * 0.15)
      )
    );

    proposals.push({
      id,
      medicineId: rec.medicineId,
      fromFacilityId: best.fromFac.id,
      toFacilityId: toFac.id,
      batchId: best.primaryBatch,
      quantity: transferQty,
      distanceKm: best.distKm,
      estimatedTransitHours: Math.max(1, Math.round((best.distKm / 48) * 10) / 10),
      donorStockBefore: best.pred.currentStock,
      donorRemainingDays,
      recipientStockBefore: rec.currentStock,
      recipientDaysBefore: rec.daysUntilStockout,
      recipientDaysAfter,
      rescuedExpiryUnits,
      priorityScore,
      status,
      rationale:
        rescuedExpiryUnits > 0
          ? `${toFac.shortName} faces stockout in ${rec.daysUntilStockout}d while ${best.fromFac.shortName} has ${rescuedExpiryUnits} expiring units. Transferring ${transferQty} units prevents shortage and rescues $${Math.round(rescuedExpiryUnits * med.unitCostUsd)} in wastage.`
          : `${toFac.shortName} has ${rec.daysUntilStockout}d of stock remaining. ${best.fromFac.shortName} holds ${best.pred.currentStock} units (${best.pred.daysUntilStockout}d cover) and can safely transfer ${transferQty} units.`,
    });
  }

  return proposals.sort((a, b) => b.priorityScore - a.priorityScore);
}

/**
 * 4. Intelligent Procurement Planning
 * Computes dynamic Reorder Points (ROP) and order quantities net of incoming transfers.
 */
export function planProcurement(
  facilities: Facility[],
  medicines: Medicine[],
  predictions: StockoutPrediction[],
  proposals: RedistributionProposal[],
  settings: EngineSettings,
  orderedIds: Set<string> = new Set()
): ProcurementRecommendation[] {
  const facMap = new Map(facilities.map((f) => [f.id, f]));
  const medMap = new Map(medicines.map((m) => [m.id, m]));
  const recs: ProcurementRecommendation[] = [];

  for (const pred of predictions) {
    const fac = facMap.get(pred.facilityId);
    const med = medMap.get(pred.medicineId);
    if (!fac || !med) continue;

    const incomingTransferUnits = proposals
      .filter((p) => p.toFacilityId === pred.facilityId && p.medicineId === pred.medicineId && p.status !== 'Rejected')
      .reduce((s, p) => s + p.quantity, 0);

    const effectiveStock = pred.currentStock + incomingTransferUnits;
    const safetyStockTarget = Math.ceil(
      1.65 * pred.demandStdDev * Math.sqrt(med.leadTimeDays) +
        pred.forecastedDailyDemand * settings.safetyStockDays
    );
    const reorderPoint = Math.ceil(pred.forecastedDailyDemand * med.leadTimeDays + safetyStockTarget);

    if (effectiveStock > reorderPoint * 1.1) continue;

    const targetStock21d = Math.ceil(pred.forecastedDailyDemand * 21 + safetyStockTarget);
    const recommendedOrderQty = Math.max(10, Math.ceil((targetStock21d - effectiveStock) / 5) * 5);
    const effectiveDaysLeft = effectiveStock / Math.max(0.25, pred.forecastedDailyDemand);
    const orderByDays = Math.max(0, Math.floor(effectiveDaysLeft - med.leadTimeDays));

    let urgency: ProcurementRecommendation['urgency'] = 'Routine';
    if (orderByDays <= 1 || effectiveDaysLeft <= med.leadTimeDays + 1) {
      urgency = 'Immediate';
    } else if (orderByDays <= 5) {
      urgency = 'Upcoming';
    }

    const id = `po-${pred.medicineId}-${pred.facilityId}`;
    recs.push({
      id,
      facilityId: pred.facilityId,
      medicineId: pred.medicineId,
      currentStock: pred.currentStock,
      incomingTransferUnits,
      forecastedDailyDemand: pred.forecastedDailyDemand,
      leadTimeDays: med.leadTimeDays,
      safetyStockTarget,
      reorderPoint,
      recommendedOrderQty,
      orderByDays,
      estimatedCostUsd: +(recommendedOrderQty * med.unitCostUsd).toFixed(2),
      urgency,
      status: orderedIds.has(id) ? 'Ordered' : 'Pending',
      rationale:
        incomingTransferUnits > 0
          ? `Even after +${incomingTransferUnits} transferred units, ${fac.shortName} will reach its ${reorderPoint}-unit Reorder Point within ${Math.max(1, Math.round(effectiveDaysLeft))}d (lead time: ${med.leadTimeDays}d).`
          : `Demand of ${pred.forecastedDailyDemand}/day with ${med.leadTimeDays}d supplier lead time places ${fac.shortName} below its ${reorderPoint}-unit Reorder Point.`,
    });
  }

  return recs.sort((a, b) => a.orderByDays - b.orderByDays);
}

/**
 * 5. AI Decision Intelligence
 * Explains why shortages/expiries occur, which facilities are impacted, and what actions mitigate risk.
 */
export function generateInsights(
  facilities: Facility[],
  medicines: Medicine[],
  predictions: StockoutPrediction[],
  expiryAlerts: ExpiryAlert[],
  proposals: RedistributionProposal[],
  procurements: ProcurementRecommendation[]
): AIDecisionInsight[] {
  const facMap = new Map(facilities.map((f) => [f.id, f]));
  const medMap = new Map(medicines.map((m) => [m.id, m]));
  const insights: AIDecisionInsight[] = [];

  // Top stockout risks
  const criticalPreds = predictions.filter((p) => p.riskLevel === 'Critical').slice(0, 3);
  for (const p of criticalPreds) {
    const fac = facMap.get(p.facilityId);
    const med = medMap.get(p.medicineId);
    if (!fac || !med) continue;
    const matchingProp = proposals.find(
      (pr) => pr.toFacilityId === p.facilityId && pr.medicineId === p.medicineId && pr.status === 'Recommended'
    );
    const donor = matchingProp ? facMap.get(matchingProp.fromFacilityId) : undefined;

    insights.push({
      id: `ins-stock-${p.facilityId}-${p.medicineId}`,
      severity: 'critical',
      category: 'Stockout',
      title: `Prevent Stockout: ${med.name.split(' (')[0]}`,
      summary: `${fac.shortName} may run out in ${p.daysUntilStockout} days (${p.currentStock} ${med.unit} left).`,
      whyItOccurs: `7-day demand is ${p.recent7dAvg}/day (${p.trendPercent >= 0 ? '+' : ''}${p.trendPercent}% vs 30-day baseline), outpacing current stock and ${med.leadTimeDays}-day supplier lead time.`,
      affectedFacilities: donor ? [fac.shortName, donor.shortName] : [fac.shortName],
      recommendedAction: matchingProp
        ? `Transfer ${matchingProp.quantity} units from ${donor?.shortName} (${matchingProp.estimatedTransitHours}h transit).`
        : `Trigger emergency procurement of ${med.name.split(' (')[0]} immediately.`,
      expectedImpact: matchingProp
        ? `Extends ${fac.shortName} coverage from ${p.daysUntilStockout}d to ${matchingProp.recipientDaysAfter}d.`
        : `Prevents critical patient care interruption.`,
      relatedProposalId: matchingProp?.id,
    });
  }

  // Top redistribution proposals
  const activeProposals = proposals.filter((pr) => pr.status === 'Recommended').slice(0, 2);
  for (const pr of activeProposals) {
    const from = facMap.get(pr.fromFacilityId);
    const to = facMap.get(pr.toFacilityId);
    const med = medMap.get(pr.medicineId);
    if (!from || !to || !med) continue;

    insights.push({
      id: `ins-redist-${pr.id}`,
      severity: 'warning',
      category: 'Redistribution',
      title: `Redistribute Resources`,
      summary: `Transfer ${pr.quantity} units of ${med.name.split(' (')[0]} from ${from.shortName} to ${to.shortName}.`,
      whyItOccurs: pr.rationale,
      affectedFacilities: [from.shortName, to.shortName],
      recommendedAction: `Approve ${pr.quantity}-unit transfer (${pr.distanceKm} km, ${pr.estimatedTransitHours}h).`,
      expectedImpact:
        pr.rescuedExpiryUnits > 0
          ? `Eliminates stockout risk and rescues ${pr.rescuedExpiryUnits} units from expiry.`
          : `Raises ${to.shortName} buffer to ${pr.recipientDaysAfter} days while keeping ${from.shortName} at ${pr.donorRemainingDays} days.`,
      relatedProposalId: pr.id,
    });
  }

  // Top procurement recommendation
  const topPo = procurements.find((po) => po.status === 'Pending');
  if (topPo) {
    const fac = facMap.get(topPo.facilityId);
    const med = medMap.get(topPo.medicineId);
    if (fac && med) {
      insights.push({
        id: `ins-po-${topPo.id}`,
        severity: 'info',
        category: 'Procurement',
        title: `Procurement Suggestion`,
        summary: `Order ${topPo.recommendedOrderQty} units of ${med.name.split(' (')[0]} for ${fac.shortName} (Lead Time: ${topPo.leadTimeDays} days).`,
        whyItOccurs: topPo.rationale,
        affectedFacilities: [fac.shortName],
        recommendedAction: `Issue Purchase Order for ${topPo.recommendedOrderQty} units ($${topPo.estimatedCostUsd.toLocaleString()}) within ${topPo.orderByDays} day(s).`,
        expectedImpact: `Restores 21-day target inventory + ${topPo.safetyStockTarget}-unit safety buffer.`,
        relatedProcurementId: topPo.id,
      });
    }
  }

  // Expiry-specific insight if any
  const topExpiry = expiryAlerts.find((e) => e.atRiskWastageUnits > 0);
  if (topExpiry) {
    const fac = facMap.get(topExpiry.facilityId);
    const med = medMap.get(topExpiry.medicineId);
    if (fac && med) {
      insights.push({
        id: `ins-exp-${topExpiry.batchId}`,
        severity: 'warning',
        category: 'Expiry',
        title: `Expiry Risk: ${med.name.split(' (')[0]}`,
        summary: `${topExpiry.atRiskWastageUnits} units (Batch ${topExpiry.batchNumber}) at ${fac.shortName} expire in ${topExpiry.daysUntilExpiry} days.`,
        whyItOccurs: `Local consumption (${topExpiry.projectedConsumedBeforeExpiry} units before ${topExpiry.expiryDate}) is lower than batch size (${topExpiry.quantity} units).`,
        affectedFacilities: [fac.shortName],
        recommendedAction: topExpiry.recommendedAction,
        expectedImpact: `Saves up to $${topExpiry.atRiskValueUsd.toLocaleString()} in avoidable medicine wastage.`,
      });
    }
  }

  return insights;
}

export function computeIntelligenceSnapshot(
  facilities: Facility[],
  medicines: Medicine[],
  batches: InventoryBatch[],
  consumption: ConsumptionSeries[],
  settings: EngineSettings,
  proposalStatuses: Map<string, 'Approved' | 'Rejected'> = new Map(),
  orderedProcurements: Set<string> = new Set()
): IntelligenceSnapshot {
  const predictions = predictStockouts(facilities, medicines, batches, consumption, settings);
  const expiryAlerts = analyzeExpiry(medicines, batches, predictions, settings);
  const redistributionProposals = optimizeRedistribution(
    facilities,
    medicines,
    batches,
    predictions,
    expiryAlerts,
    settings,
    proposalStatuses
  );
  const procurementRecommendations = planProcurement(
    facilities,
    medicines,
    predictions,
    redistributionProposals,
    settings,
    orderedProcurements
  );
  const insights = generateInsights(
    facilities,
    medicines,
    predictions,
    expiryAlerts,
    redistributionProposals,
    procurementRecommendations
  );

  const atRiskOfStockoutCount = predictions.filter((p) => p.daysUntilStockout <= settings.stockoutWarningDays).length;
  const expiringSoonCount = expiryAlerts.filter((e) => e.daysUntilExpiry <= settings.expiryWarningDays).length;
  const activeTransfers = redistributionProposals.filter((r) => r.status === 'Recommended');
  const totalUnitsInNetwork = batches.reduce((s, b) => s + b.quantity, 0);

  const rescuedUnitsTotal = redistributionProposals
    .filter((r) => r.status !== 'Rejected')
    .reduce((s, r) => s + r.rescuedExpiryUnits, 0);
  const totalAtRiskExpiryUnits = expiryAlerts.reduce((s, e) => s + e.atRiskWastageUnits, 0);
  const mitigatedStockouts = redistributionProposals.filter((r) => r.status !== 'Rejected').length;

  const stockoutRiskReductionPct =
    atRiskOfStockoutCount > 0
      ? Math.min(96, Math.round((mitigatedStockouts / atRiskOfStockoutCount) * 88 + 8))
      : 94;
  const medicineWasteReductionPct =
    totalAtRiskExpiryUnits > 0
      ? Math.min(92, Math.round((rescuedUnitsTotal / totalAtRiskExpiryUnits) * 85))
      : 72;

  const medCostMap = new Map(medicines.map((m) => [m.id, m.unitCostUsd]));
  const estimatedSavingsUsd = Math.round(
    redistributionProposals
      .filter((r) => r.status !== 'Rejected')
      .reduce((s, r) => s + r.rescuedExpiryUnits * (medCostMap.get(r.medicineId) ?? 15) + r.quantity * 4, 0)
  );

  return {
    predictions,
    expiryAlerts,
    redistributionProposals,
    procurementRecommendations,
    insights,
    kpis: {
      totalMedicinesTracked: medicines.length,
      totalUnitsInNetwork,
      atRiskOfStockoutCount,
      expiringSoonCount,
      suggestedTransfersCount: activeTransfers.length,
      pendingOrdersCount: procurementRecommendations.filter((p) => p.status === 'Pending').length,
    },
    impactMetrics: {
      stockoutRiskReductionPct,
      medicineWasteReductionPct,
      patientCareContinuityPct: Math.min(100, 82 + Math.round(stockoutRiskReductionPct * 0.18)),
      estimatedSavingsUsd,
    },
  };
}
