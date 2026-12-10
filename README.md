# Project MedSupply — AI-Powered Medicine Supply Intelligence Platform

> **Predict • Plan • Prevent** — Preventing essential medicine stockouts before they happen through predictive demand forecasting, Monte Carlo risk simulation, FEFO expiry intelligence, and automated inter-facility redistribution.

---

## 1. Chosen Vertical
**Healthcare — The Last-Mile Healthcare Crisis: Preventing Essential Medicine Stockouts Before They Happen**

Healthcare facilities frequently experience sudden stockouts of essential medicines while nearby clinics or hospitals hold unused surplus—often at risk of expiring before local consumption. Project MedSupply solves this last-mile visibility, forecasting, and allocation problem.

---

## 2. Approach & Logic
1. **Predictive Stockout Intelligence (`src/engine/intelligence.ts` — `predictStockouts`)**
   - Combines 30-day historical consumption, 7-day weighted demand, and Ordinary Least Squares (OLS) linear trend regression to forecast daily consumption, 90% confidence bands, and **Days Until Stockout**.
2. **Monte Carlo Probabilistic Risk Simulation (`src/engine/monteCarlo.ts` — `runMonteCarloRisk`)**
   - Runs **400 stochastic daily demand simulations** per facility-medicine pair using demand volatility ($\sigma$) to compute **7-day & 14-day Stockout Probability (%)** and **P5–P95 confidence intervals**.
3. **Medicine Expiry Intelligence (`analyzeExpiry`)**
   - Performs batch-level **FEFO (First-Expired, First-Out)** simulation per facility to quantify units at risk of expiring before local consumption and avoidable wastage value ($).
4. **Smart Resource Redistribution (`optimizeRedistribution`)**
   - Matches at-risk recipient facilities with surplus/expiring donor facilities while enforcing **safety-stock buffers**, **cold-chain capability**, and **distance/transit-time** constraints.
5. **Intelligent Procurement Planning (`planProcurement`)**
   - Computes dynamic **Reorder Points (ROP)** and order quantities net of incoming redistribution transfers so facilities never over-order.
6. **AI Decision Intelligence & 14-Day Digital Twin (`generateInsights`, `computeDigitalTwinComparison`, `answerCopilotQuery`)**
   - Explains *why* shortages/expiries occur, compares **Reactive (No AI)** vs. **Proactive (MedSupply AI)** service levels over 14 days, and powers the interactive **Ask MedSupply AI Copilot**.

---

## 3. How the Solution Works
- **Built-In Scenarios**:
  - **Reference Case (3 Facilities)**: Models the exact benchmark scenario (Facility A, B, C with Medicine X, Y, Z) demonstrating Facility A's ~4-day stockout risk for Medicine X and Facility B's expiring surplus redistribution.
  - **Regional Network (6 Facilities, 24 Medicines)**: Full multi-facility healthcare network with cold-chain constraints and live **+40% Outbreak Surge** simulation.
- **Interactive Execution**: Users can approve & execute transfers (updating live FEFO batch quantities and audit logs), add new stock batches, issue Purchase Orders, query the AI Copilot, and export JSON intelligence reports.

---

## 4. Assumptions Made
- **Simulated Supply-Chain Data**: Facility coordinates, 30-day daily consumption histories, batch expiry dates, unit costs, and supplier lead times are deterministically simulated in `src/engine/data.ts` (no physical intervention required).
- **Transit & Cold-Chain Constraints**: Inter-facility transit time is estimated from Euclidean facility distance (~48 km/h average), and cold-chain medicines (`coldChainRequired: true`) are only routed to facilities with `coldChainCapable: true`.
- **Safety Stock Policy**: Donor facilities retain a minimum safety buffer (`safetyStockDays + 5` days) before surplus is eligible for redistribution.

---

## 5. Quick Start & Verification

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run 9 Vitest unit tests
npm run build    # Type-check & production build
```

### Cloud Run Deployment
Includes a production multi-stage `Dockerfile` and `nginx.conf` configured for port `8080`:
```bash
gcloud run deploy project-medsupply --source . --region us-central1 --allow-unauthenticated
```
