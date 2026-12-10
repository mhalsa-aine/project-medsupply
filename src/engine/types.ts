export type FacilityType = 'Hospital' | 'Clinic' | 'PharmaHub';

export interface Facility {
  id: string;
  name: string;
  shortName: string;
  type: FacilityType;
  region: string;
  /** Normalized 0..100 coordinates for the network map and Haversine-like distance */
  coords: { x: number; y: number };
  coldChainCapable: boolean;
}

export interface Medicine {
  id: string;
  name: string;
  genericName: string;
  category: 'Antibiotic' | 'Emergency' | 'Chronic Care' | 'Vaccine' | 'Analgesic' | 'IV Fluid';
  unit: string;
  unitCostUsd: number;
  leadTimeDays: number;
  coldChainRequired: boolean;
  isEssential: boolean;
}

export interface InventoryBatch {
  id: string;
  facilityId: string;
  medicineId: string;
  batchNumber: string;
  quantity: number;
  /** ISO date string YYYY-MM-DD */
  expiryDate: string;
}

export interface ConsumptionSeries {
  facilityId: string;
  medicineId: string;
  /** Last 30 days of daily usage (oldest -> newest) */
  dailyHistory: number[];
}

export interface EngineSettings {
  referenceDate: string; // YYYY-MM-DD
  forecastHorizonDays: number;
  stockoutWarningDays: number;
  expiryWarningDays: number;
  safetyStockDays: number;
  /** Live what-if simulation multiplier (1.0 = baseline, 1.4 = +40% surge) */
  demandMultiplier: number;
}

export type RiskLevel = 'Critical' | 'Warning' | 'Healthy';

export interface ForecastPoint {
  day: number;
  label: string;
  projectedStock: number;
  lowerBound: number;
  upperBound: number;
}

export interface StockoutPrediction {
  facilityId: string;
  medicineId: string;
  currentStock: number;
  avgDailyDemand: number;
  recent7dAvg: number;
  trendPercent: number;
  forecastedDailyDemand: number;
  demandStdDev: number;
  daysUntilStockout: number;
  stockoutDate: string | null;
  riskLevel: RiskLevel;
  projectedSeries: ForecastPoint[];
}

export interface ExpiryAlert {
  batchId: string;
  facilityId: string;
  medicineId: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string;
  daysUntilExpiry: number;
  projectedConsumedBeforeExpiry: number;
  atRiskWastageUnits: number;
  atRiskValueUsd: number;
  riskLevel: 'Critical' | 'Expiring Soon' | 'Healthy';
  recommendedAction: string;
}

export interface RedistributionProposal {
  id: string;
  medicineId: string;
  fromFacilityId: string;
  toFacilityId: string;
  batchId: string;
  quantity: number;
  distanceKm: number;
  estimatedTransitHours: number;
  donorStockBefore: number;
  donorRemainingDays: number;
  recipientStockBefore: number;
  recipientDaysBefore: number;
  recipientDaysAfter: number;
  rescuedExpiryUnits: number;
  priorityScore: number;
  status: 'Recommended' | 'Approved' | 'Rejected';
  rationale: string;
}

export interface ProcurementRecommendation {
  id: string;
  facilityId: string;
  medicineId: string;
  currentStock: number;
  incomingTransferUnits: number;
  forecastedDailyDemand: number;
  leadTimeDays: number;
  safetyStockTarget: number;
  reorderPoint: number;
  recommendedOrderQty: number;
  orderByDays: number;
  estimatedCostUsd: number;
  urgency: 'Immediate' | 'Upcoming' | 'Routine';
  status: 'Pending' | 'Ordered';
  rationale: string;
}

export interface AIDecisionInsight {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category: 'Stockout' | 'Expiry' | 'Redistribution' | 'Procurement';
  title: string;
  summary: string;
  whyItOccurs: string;
  affectedFacilities: string[];
  recommendedAction: string;
  expectedImpact: string;
  relatedProposalId?: string;
  relatedProcurementId?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  details: string;
  type: 'transfer' | 'procurement' | 'simulation' | 'inventory';
}

export interface IntelligenceSnapshot {
  predictions: StockoutPrediction[];
  expiryAlerts: ExpiryAlert[];
  redistributionProposals: RedistributionProposal[];
  procurementRecommendations: ProcurementRecommendation[];
  insights: AIDecisionInsight[];
  kpis: {
    totalMedicinesTracked: number;
    totalUnitsInNetwork: number;
    atRiskOfStockoutCount: number;
    expiringSoonCount: number;
    suggestedTransfersCount: number;
    pendingOrdersCount: number;
  };
  impactMetrics: {
    stockoutRiskReductionPct: number;
    medicineWasteReductionPct: number;
    patientCareContinuityPct: number;
    estimatedSavingsUsd: number;
  };
}

export type ScenarioId = 'reference' | 'regional';
