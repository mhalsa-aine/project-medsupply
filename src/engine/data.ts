import type {
  ConsumptionSeries,
  EngineSettings,
  Facility,
  InventoryBatch,
  Medicine,
  ScenarioId,
} from './types';

export const DEFAULT_SETTINGS: EngineSettings = {
  referenceDate: '2026-12-10',
  forecastHorizonDays: 14,
  stockoutWarningDays: 7,
  expiryWarningDays: 30,
  safetyStockDays: 5,
  demandMultiplier: 1.0,
};

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Generates a deterministic 30-day consumption history around a mean with optional trend */
function makeHistory(base: number, trendPerDay: number, seed: number): number[] {
  const arr: number[] = [];
  for (let i = 0; i < 30; i++) {
    const wave = Math.sin((i + seed) * 0.7) * (base * 0.14) + Math.cos((i + seed) * 1.3) * (base * 0.08);
    const val = Math.max(0.2, +(base + trendPerDay * i + wave).toFixed(2));
    arr.push(val);
  }
  return arr;
}

export interface ScenarioDataset {
  id: ScenarioId;
  label: string;
  description: string;
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  consumption: ConsumptionSeries[];
}

export function getScenarioDataset(scenarioId: ScenarioId, refDate = DEFAULT_SETTINGS.referenceDate): ScenarioDataset {
  if (scenarioId === 'reference') {
    const facilities: Facility[] = [
      {
        id: 'fac-a',
        name: 'Facility A — Metro General Hospital',
        shortName: 'Facility A',
        type: 'Hospital',
        region: 'Central Metro',
        coords: { x: 24, y: 68 },
        coldChainCapable: true,
      },
      {
        id: 'fac-b',
        name: 'Facility B — District Care Center',
        shortName: 'Facility B',
        type: 'PharmaHub',
        region: 'North District',
        coords: { x: 66, y: 28 },
        coldChainCapable: true,
      },
      {
        id: 'fac-c',
        name: 'Facility C — Rural Health Clinic',
        shortName: 'Facility C',
        type: 'Clinic',
        region: 'East Valley',
        coords: { x: 78, y: 74 },
        coldChainCapable: false,
      },
    ];

    const medicines: Medicine[] = [
      {
        id: 'med-x',
        name: 'Medicine X (Ceftriaxone 1g IV)',
        genericName: 'Ceftriaxone Sodium',
        category: 'Antibiotic',
        unit: 'units',
        unitCostUsd: 14.5,
        leadTimeDays: 5,
        coldChainRequired: false,
        isEssential: true,
      },
      {
        id: 'med-y',
        name: 'Medicine Y (Epinephrine 1mg/mL)',
        genericName: 'Epinephrine',
        category: 'Emergency',
        unit: 'units',
        unitCostUsd: 22.0,
        leadTimeDays: 3,
        coldChainRequired: false,
        isEssential: true,
      },
      {
        id: 'med-z',
        name: 'Medicine Z (Insulin Glargine)',
        genericName: 'Insulin Glargine',
        category: 'Chronic Care',
        unit: 'units',
        unitCostUsd: 38.0,
        leadTimeDays: 6,
        coldChainRequired: true,
        isEssential: true,
      },
    ];

    const batches: InventoryBatch[] = [
      // Medicine X: A=5, B=100 (60 expiring in 18d + 40 in 95d), C=20
      { id: 'b-ax', facilityId: 'fac-a', medicineId: 'med-x', batchNumber: 'CX-204A', quantity: 5, expiryDate: addDaysIso(refDate, 45) },
      { id: 'b-bx1', facilityId: 'fac-b', medicineId: 'med-x', batchNumber: 'CX-188B', quantity: 60, expiryDate: addDaysIso(refDate, 18) },
      { id: 'b-bx2', facilityId: 'fac-b', medicineId: 'med-x', batchNumber: 'CX-290B', quantity: 40, expiryDate: addDaysIso(refDate, 95) },
      { id: 'b-cx', facilityId: 'fac-c', medicineId: 'med-x', batchNumber: 'CX-211C', quantity: 20, expiryDate: addDaysIso(refDate, 60) },

      // Medicine Y: A=80 (45 expiring in 24d + 35 in 110d), B=10, C=15
      { id: 'b-ay1', facilityId: 'fac-a', medicineId: 'med-y', batchNumber: 'EP-101A', quantity: 45, expiryDate: addDaysIso(refDate, 24) },
      { id: 'b-ay2', facilityId: 'fac-a', medicineId: 'med-y', batchNumber: 'EP-202A', quantity: 35, expiryDate: addDaysIso(refDate, 110) },
      { id: 'b-by', facilityId: 'fac-b', medicineId: 'med-y', batchNumber: 'EP-109B', quantity: 10, expiryDate: addDaysIso(refDate, 70) },
      { id: 'b-cy', facilityId: 'fac-c', medicineId: 'med-y', batchNumber: 'EP-115C', quantity: 15, expiryDate: addDaysIso(refDate, 55) },

      // Medicine Z: A=20, B=15, C=120
      { id: 'b-az', facilityId: 'fac-a', medicineId: 'med-z', batchNumber: 'IN-401A', quantity: 20, expiryDate: addDaysIso(refDate, 50) },
      { id: 'b-bz', facilityId: 'fac-b', medicineId: 'med-z', batchNumber: 'IN-409B', quantity: 15, expiryDate: addDaysIso(refDate, 65) },
      { id: 'b-cz1', facilityId: 'fac-c', medicineId: 'med-z', batchNumber: 'IN-310C', quantity: 70, expiryDate: addDaysIso(refDate, 22) },
      { id: 'b-cz2', facilityId: 'fac-c', medicineId: 'med-z', batchNumber: 'IN-450C', quantity: 50, expiryDate: addDaysIso(refDate, 120) },
    ];

    const consumption: ConsumptionSeries[] = [
      // Med X: Facility A ~1.25/day (5 units -> 4 days!), B ~1.4/day, C ~1.0/day
      { facilityId: 'fac-a', medicineId: 'med-x', dailyHistory: makeHistory(0.95, 0.02, 1) },
      { facilityId: 'fac-b', medicineId: 'med-x', dailyHistory: makeHistory(1.45, -0.005, 3) },
      { facilityId: 'fac-c', medicineId: 'med-x', dailyHistory: makeHistory(1.0, 0.0, 5) },

      // Med Y: Facility A ~1.6/day, B ~2.1/day (10 units -> ~4.8 days!), C ~1.3/day
      { facilityId: 'fac-a', medicineId: 'med-y', dailyHistory: makeHistory(1.5, 0.005, 2) },
      { facilityId: 'fac-b', medicineId: 'med-y', dailyHistory: makeHistory(1.75, 0.025, 4) },
      { facilityId: 'fac-c', medicineId: 'med-y', dailyHistory: makeHistory(1.3, 0.0, 6) },

      // Med Z: Facility A ~1.8/day, B ~2.5/day (15 units -> 6 days!), C ~1.5/day
      { facilityId: 'fac-a', medicineId: 'med-z', dailyHistory: makeHistory(1.7, 0.005, 7) },
      { facilityId: 'fac-b', medicineId: 'med-z', dailyHistory: makeHistory(2.1, 0.03, 8) },
      { facilityId: 'fac-c', medicineId: 'med-z', dailyHistory: makeHistory(1.45, 0.0, 9) },
    ];

    return {
      id: 'reference',
      label: 'Reference Case (3 Facilities)',
      description: 'Exact 3-facility benchmark: Facility A/B/C with Medicine X, Y, and Z.',
      facilities,
      medicines,
      batches,
      consumption,
    };
  }

  // Regional 6-facility, 24-medicine network
  const facilities: Facility[] = [
    { id: 'fac-a', name: 'Metro General Hospital', shortName: 'Metro General', type: 'Hospital', region: 'Central', coords: { x: 24, y: 66 }, coldChainCapable: true },
    { id: 'fac-b', name: 'Northgate Pharma Hub', shortName: 'Northgate Hub', type: 'PharmaHub', region: 'North', coords: { x: 58, y: 22 }, coldChainCapable: true },
    { id: 'fac-c', name: 'East Valley Clinic', shortName: 'East Valley', type: 'Clinic', region: 'East', coords: { x: 82, y: 54 }, coldChainCapable: true },
    { id: 'fac-d', name: 'Westbridge District Hospital', shortName: 'Westbridge', type: 'Hospital', region: 'West', coords: { x: 16, y: 30 }, coldChainCapable: true },
    { id: 'fac-e', name: 'Southport Community Clinic', shortName: 'Southport', type: 'Clinic', region: 'South', coords: { x: 52, y: 80 }, coldChainCapable: false },
    { id: 'fac-f', name: 'Highland Rural Post', shortName: 'Highland Post', type: 'Clinic', region: 'Highland', coords: { x: 84, y: 24 }, coldChainCapable: false },
  ];

  const medCatalog: Array<Omit<Medicine, 'id'> & { id: string }> = [
    { id: 'med-01', name: 'Ceftriaxone 1g IV (Med X)', genericName: 'Ceftriaxone Sodium', category: 'Antibiotic', unit: 'vials', unitCostUsd: 14.5, leadTimeDays: 5, coldChainRequired: false, isEssential: true },
    { id: 'med-02', name: 'Epinephrine 1mg/mL (Med Y)', genericName: 'Epinephrine', category: 'Emergency', unit: 'ampoules', unitCostUsd: 22.0, leadTimeDays: 3, coldChainRequired: false, isEssential: true },
    { id: 'med-03', name: 'Insulin Glargine (Med Z)', genericName: 'Insulin Glargine', category: 'Chronic Care', unit: 'pens', unitCostUsd: 38.0, leadTimeDays: 6, coldChainRequired: true, isEssential: true },
    { id: 'med-04', name: 'Amoxicillin 500mg', genericName: 'Amoxicillin', category: 'Antibiotic', unit: 'packs', unitCostUsd: 8.2, leadTimeDays: 4, coldChainRequired: false, isEssential: true },
    { id: 'med-05', name: 'Normal Saline 0.9% 500mL', genericName: 'Sodium Chloride', category: 'IV Fluid', unit: 'bags', unitCostUsd: 4.5, leadTimeDays: 3, coldChainRequired: false, isEssential: true },
    { id: 'med-06', name: 'Oxytocin 10 IU/mL', genericName: 'Oxytocin', category: 'Emergency', unit: 'ampoules', unitCostUsd: 11.0, leadTimeDays: 4, coldChainRequired: true, isEssential: true },
    { id: 'med-07', name: 'Paracetamol IV 10mg/mL', genericName: 'Acetaminophen', category: 'Analgesic', unit: 'vials', unitCostUsd: 6.8, leadTimeDays: 4, coldChainRequired: false, isEssential: true },
    { id: 'med-08', name: 'Azithromycin 500mg', genericName: 'Azithromycin', category: 'Antibiotic', unit: 'packs', unitCostUsd: 12.4, leadTimeDays: 5, coldChainRequired: false, isEssential: true },
    { id: 'med-09', name: 'Salbutamol Inhaler 100mcg', genericName: 'Albuterol', category: 'Chronic Care', unit: 'inhalers', unitCostUsd: 15.0, leadTimeDays: 5, coldChainRequired: false, isEssential: true },
    { id: 'med-10', name: 'Heparin 5000 IU/mL', genericName: 'Heparin Sodium', category: 'Emergency', unit: 'vials', unitCostUsd: 19.5, leadTimeDays: 4, coldChainRequired: false, isEssential: true },
    { id: 'med-11', name: 'Metformin 850mg', genericName: 'Metformin HCl', category: 'Chronic Care', unit: 'packs', unitCostUsd: 5.5, leadTimeDays: 5, coldChainRequired: false, isEssential: true },
    { id: 'med-12', name: 'Ondansetron 4mg/2mL', genericName: 'Ondansetron', category: 'Emergency', unit: 'ampoules', unitCostUsd: 9.2, leadTimeDays: 3, coldChainRequired: false, isEssential: false },
    { id: 'med-13', name: 'Ringer Lactate 500mL', genericName: 'Compound Sodium Lactate', category: 'IV Fluid', unit: 'bags', unitCostUsd: 5.0, leadTimeDays: 3, coldChainRequired: false, isEssential: true },
    { id: 'med-14', name: 'Meropenem 1g IV', genericName: 'Meropenem', category: 'Antibiotic', unit: 'vials', unitCostUsd: 29.0, leadTimeDays: 6, coldChainRequired: false, isEssential: true },
    { id: 'med-15', name: 'Atropine Sulfate 0.6mg', genericName: 'Atropine', category: 'Emergency', unit: 'ampoules', unitCostUsd: 7.4, leadTimeDays: 4, coldChainRequired: false, isEssential: true },
    { id: 'med-16', name: 'Amlodipine 5mg', genericName: 'Amlodipine Besylate', category: 'Chronic Care', unit: 'packs', unitCostUsd: 4.8, leadTimeDays: 5, coldChainRequired: false, isEssential: true },
    { id: 'med-17', name: 'Tetanus Toxoid Vaccine', genericName: 'Tetanus Vaccine', category: 'Vaccine', unit: 'doses', unitCostUsd: 13.0, leadTimeDays: 7, coldChainRequired: true, isEssential: true },
    { id: 'med-18', name: 'Morphine Sulfate 10mg/mL', genericName: 'Morphine', category: 'Analgesic', unit: 'ampoules', unitCostUsd: 16.5, leadTimeDays: 5, coldChainRequired: false, isEssential: true },
    { id: 'med-19', name: 'Doxycycline 100mg', genericName: 'Doxycycline', category: 'Antibiotic', unit: 'packs', unitCostUsd: 7.0, leadTimeDays: 4, coldChainRequired: false, isEssential: true },
    { id: 'med-20', name: 'Furosemide 20mg/2mL', genericName: 'Furosemide', category: 'Emergency', unit: 'ampoules', unitCostUsd: 6.2, leadTimeDays: 4, coldChainRequired: false, isEssential: true },
    { id: 'med-21', name: 'Rabies Vaccine (Purified)', genericName: 'Rabies Vaccine', category: 'Vaccine', unit: 'doses', unitCostUsd: 42.0, leadTimeDays: 7, coldChainRequired: true, isEssential: true },
    { id: 'med-22', name: 'Dextrose 5% 500mL', genericName: 'Glucose 5%', category: 'IV Fluid', unit: 'bags', unitCostUsd: 4.6, leadTimeDays: 3, coldChainRequired: false, isEssential: true },
    { id: 'med-23', name: 'Ciprofloxacin 500mg', genericName: 'Ciprofloxacin', category: 'Antibiotic', unit: 'packs', unitCostUsd: 9.8, leadTimeDays: 4, coldChainRequired: false, isEssential: true },
    { id: 'med-24', name: 'Hydrocortisone 100mg IV', genericName: 'Hydrocortisone', category: 'Emergency', unit: 'vials', unitCostUsd: 10.5, leadTimeDays: 4, coldChainRequired: false, isEssential: true },
  ];

  const batches: InventoryBatch[] = [];
  const consumption: ConsumptionSeries[] = [];

  medCatalog.forEach((med, mIdx) => {
    facilities.forEach((fac, fIdx) => {
      // Skip cold-chain meds at non-cold-chain clinics unless stocked minimally
      if (med.coldChainRequired && !fac.coldChainCapable) return;

      const seed = mIdx * 7 + fIdx * 13;
      const baseDemand = 1.2 + ((mIdx + fIdx) % 4) * 0.65;
      let qty = Math.round(baseDemand * (16 + ((seed * 5) % 28)));
      let expiryDays = 65 + ((seed * 11) % 90);
      let trend = 0.0;

      // Inject realistic supply-chain imbalances for compelling AI detection
      if (mIdx === 0 && fIdx === 0) {
        // Ceftriaxone at Metro General -> 4 days stockout!
        qty = 5;
        trend = 0.025;
      } else if (mIdx === 0 && fIdx === 1) {
        // Ceftriaxone at Northgate Hub -> 100 units, 60 expiring in 16 days
        batches.push({
          id: `b-${med.id}-${fac.id}-1`,
          facilityId: fac.id,
          medicineId: med.id,
          batchNumber: `LOT-${100 + mIdx}${fIdx}A`,
          quantity: 60,
          expiryDate: addDaysIso(refDate, 16),
        });
        qty = 40;
        expiryDays = 105;
      } else if (mIdx === 1 && fIdx === 4) {
        // Epinephrine at Southport Clinic -> 3.5 days stockout!
        qty = 7;
        trend = 0.02;
      } else if (mIdx === 1 && fIdx === 0) {
        // Metro General has surplus Epinephrine expiring soon
        batches.push({
          id: `b-${med.id}-${fac.id}-1`,
          facilityId: fac.id,
          medicineId: med.id,
          batchNumber: `LOT-${200 + mIdx}${fIdx}X`,
          quantity: 50,
          expiryDate: addDaysIso(refDate, 21),
        });
        qty = 45;
      } else if (mIdx === 2 && fIdx === 2) {
        // Insulin Glargine at East Valley -> 5 days left!
        qty = 9;
        trend = 0.015;
      } else if (mIdx === 2 && fIdx === 3) {
        // Westbridge has surplus Insulin
        qty = 95;
        expiryDays = 25;
      } else if (mIdx === 5 && fIdx === 3) {
        // Oxytocin low at Westbridge
        qty = 8;
        trend = 0.02;
      } else if (mIdx === 5 && fIdx === 1) {
        // Oxytocin surplus at Northgate
        qty = 85;
        expiryDays = 23;
      }

      batches.push({
        id: `b-${med.id}-${fac.id}-main`,
        facilityId: fac.id,
        medicineId: med.id,
        batchNumber: `LOT-${300 + mIdx * 3 + fIdx}`,
        quantity: qty,
        expiryDate: addDaysIso(refDate, expiryDays),
      });

      consumption.push({
        facilityId: fac.id,
        medicineId: med.id,
        dailyHistory: makeHistory(baseDemand, trend, seed),
      });
    });
  });

  return {
    id: 'regional',
    label: 'Regional Network (6 Facilities, 24 Meds)',
    description: 'Full regional healthcare supply network with 24 essential medicines and cold-chain constraints.',
    facilities,
    medicines: medCatalog,
    batches,
    consumption,
  };
}
