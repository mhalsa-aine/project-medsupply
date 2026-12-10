# Project MedSupply — AI-Powered Medicine Supply Intelligence Platform

> **Predict • Plan • Prevent** — Preventing essential medicine stockouts before they happen through predictive demand forecasting, FEFO expiry intelligence, and automated inter-facility redistribution.

---

## 1. The Problem
Healthcare facilities frequently experience sudden stockouts of essential medicines while nearby clinics or hospitals hold unused surplus—often at risk of expiring before local consumption. Lack of cross-facility visibility, reactive ordering, and poor demand forecasting lead to preventable patient care interruptions and medicine wastage.

## 2. Core AI Features
1. **Predictive Stockout Intelligence** (`predictStockouts`)
   - Combines 30-day historical consumption, 7-day weighted demand, and Ordinary Least Squares (OLS) linear trend regression to forecast daily consumption, confidence bands, and **Days Until Stockout**.
2. **Medicine Expiry Intelligence** (`analyzeExpiry`)
   - Performs batch-level **FEFO (First-Expired, First-Out)** simulation per facility to quantify units likely to expire before local consumption and flag avoidable wastage value.
3. **Smart Resource Redistribution** (`optimizeRedistribution`)
   - Matches at-risk recipient facilities with surplus/expiring donor facilities while enforcing **safety-stock buffers**, **cold-chain capability**, and **distance/transit-time** constraints.
4. **Intelligent Procurement Planning** (`planProcurement`)
   - Computes dynamic **Reorder Points (ROP)** and safety stock targets net of incoming redistribution transfers so facilities never over-order.
5. **AI Decision Intelligence** (`generateInsights`)
   - Provides explainable root-cause rationales (*why* a shortage or expiry risk occurs, *which* facilities are impacted, and *what* action mitigates it) with one-click execution and audit logging.

---

## 3. Built-In Scenarios
- **Reference Case (3 Facilities)**: Models the exact benchmark scenario (Facility A, B, C with Medicine X, Y, Z) demonstrating Facility A's 4-day stockout risk for Medicine X and Facility B's expiring surplus redistribution.
- **Regional Network (6 Facilities, 24 Medicines)**: Full multi-facility healthcare network with cold-chain constraints, 24 essential medicines, and live **+40% Outbreak Surge** simulation.

---

## 4. Quick Start

```bash
npm install
npm run dev
```

### Run Automated Tests
```bash
npm test
```

### Production Build
```bash
npm run build
```

---

## 5. Tech Stack
- **Frontend**: React 18, TypeScript, Tailwind CSS v4, Lucide Icons
- **AI Engine**: Pure TypeScript (`src/engine/intelligence.ts`) — zero-latency client-side forecasting & optimization
- **Testing**: Vitest (`src/engine/__tests__/intelligence.test.ts`)
