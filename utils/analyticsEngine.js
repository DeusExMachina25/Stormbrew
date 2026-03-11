/* ══════════════════════════════════════════════════════════
   ANALYTICS ENGINE  — extracted from stormcrow-analytics.jsx
   Pure JS; no React dependencies.
══════════════════════════════════════════════════════════ */

export const cl  = (v, a, b) => Math.max(a, Math.min(b, v));
export const rnd = (lo, hi) => Math.random() * (hi - lo) + lo;
export const fmt$ = v => v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${Math.round(v)}`;

export const STRATEGIES = {
  conservative: { id: "conservative", label: "Conservative", icon: "🛡️", color: "#3B82F6", orderRate: 150, safetyStock: 0.30, desc: "High buffer — resilient to shocks" },
  balanced:     { id: "balanced",     label: "Balanced",     icon: "⚖️", color: "#14B8A6", orderRate: 120, safetyStock: 0.18, desc: "Moderate — industry standard" },
  aggressive:   { id: "aggressive",   label: "Aggressive",   icon: "⚡", color: "#F97316", orderRate: 100, safetyStock: 0.08, desc: "Lean — high upside, fragile" },
  custom:       { id: "custom",       label: "Custom",       icon: "🎛️", color: "#A855F7", orderRate: 115, safetyStock: 0.14, desc: "Your configuration" },
};

export function runFullSim({ strategy, budget, z0, weeks = 16, runs = 120, eventShocks = [] }) {
  const { orderRate, safetyStock } = strategy;
  const allPaths = [], allMetrics = [];

  for (let r = 0; r < runs; r++) {
    let cash = budget, zScore = z0, inventory = orderRate * safetyStock * 8;
    let stockouts = 0, totalCost = 0, totalRevenue = 0, bankrupt = false;
    const cashPath = [cash], zPath = [zScore], inventoryPath = [inventory];

    for (let w = 0; w < weeks; w++) {
      const hasShock = eventShocks.some(s => s.week === w);
      const disruptMulti = hasShock ? rnd(0.2, 0.5) : rnd(0.88, 1.12);
      const delivery = orderRate * disruptMulti;
      inventory = Math.max(0, inventory + delivery);

      const demandNoise = rnd(0.80, 1.22);
      const demand = orderRate * demandNoise;
      const filled = Math.min(inventory, demand);
      if (filled < demand * 0.95) { stockouts++; zScore = cl(zScore - rnd(0.03, 0.08), 0.3, 4); }
      inventory = Math.max(0, inventory - filled);
      const revenue = filled * rnd(7.8, 9.2);
      totalRevenue += revenue;

      const holdingCost = inventory * rnd(0.6, 1.0);
      const orderCost = delivery * rnd(3.8, 4.6) + (hasShock ? rnd(800, 2800) : 0);
      const opex = rnd(1400, 2600);
      const weekCost = holdingCost + orderCost + opex;
      totalCost += weekCost;
      cash = cl(cash + revenue - weekCost, -80000, 999999);

      zScore = cl(zScore + rnd(-0.09, 0.07), 0.4, 4.0);
      if (zScore < 1.23 || cash < -5000) { bankrupt = true; break; }

      cashPath.push(cash); zPath.push(zScore); inventoryPath.push(inventory);
    }
    allPaths.push({ cashPath, zPath, inventoryPath, bankrupt });
    allMetrics.push({ finalCash: cash, finalZ: zScore, stockouts, totalCost, totalRevenue, bankrupt });
  }

  const sortedCash = allMetrics.map(m => m.finalCash).sort((a, b) => a - b);
  const pct = p => sortedCash[Math.floor(p * runs / 100)] ?? sortedCash[sortedCash.length - 1];
  const mean = arr => arr.reduce((s, v) => s + v, 0) / arr.length;

  const bandData = Array.from({ length: weeks + 1 }, (_, i) => {
    const vals = allPaths.map(p => p.cashPath[Math.min(i, p.cashPath.length - 1)] ?? p.cashPath[p.cashPath.length - 1]).sort((a, b) => a - b);
    const n = vals.length;
    return { w: i, p5: vals[Math.floor(0.05 * n)] ?? 0, p25: vals[Math.floor(0.25 * n)] ?? 0, p50: vals[Math.floor(0.50 * n)] ?? 0, p75: vals[Math.floor(0.75 * n)] ?? 0, p95: vals[Math.floor(0.95 * n)] ?? 0 };
  });

  const zBands = Array.from({ length: weeks + 1 }, (_, i) => {
    const vals = allPaths.map(p => p.zPath[Math.min(i, p.zPath.length - 1)] ?? p.zPath[p.zPath.length - 1]).sort((a, b) => a - b);
    const n = vals.length;
    return { w: i, p25: vals[Math.floor(0.25 * n)] ?? 0, p50: vals[Math.floor(0.50 * n)] ?? 0, p75: vals[Math.floor(0.75 * n)] ?? 0 };
  });

  return {
    bandData, zBands,
    pBankrupt: allMetrics.filter(m => m.bankrupt).length / runs,
    var95: pct(5), median: pct(50), p75: pct(75),
    avgCost: mean(allMetrics.map(m => m.totalCost)),
    avgRevenue: mean(allMetrics.map(m => m.totalRevenue)),
    avgStockouts: mean(allMetrics.map(m => m.stockouts)),
    avgFinalZ: mean(allMetrics.map(m => m.finalZ)),
    samplePaths: allPaths.slice(0, 20),
  };
}

/**
 * Build a weekly timeline object from real game state.
 *
 * @param {object} params
 * @param {number}   params.startBudget
 * @param {number}   params.startZ
 * @param {number[]} params.cashHistory   - length == weeks+1 (week 0 … week N)
 * @param {number[]} params.zHistory      - same length
 * @param {Array}    params.costBreakdown - one entry per week with { week, opex, holding, orderCost, crisis, revenue, netCash, z, event }
 */
export function buildTimeline({ startBudget, startZ, cashHistory, zHistory, costBreakdown }) {
  const totalCostByCategory = { opex: 0, holding: 0, orderCost: 0, crisisCost: 0, revenue: 0 };
  for (const row of costBreakdown) {
    totalCostByCategory.opex      += row.opex      ?? 0;
    totalCostByCategory.holding   += row.holding   ?? 0;
    totalCostByCategory.orderCost += row.orderCost ?? 0;
    totalCostByCategory.crisisCost+= row.crisis    ?? 0;
    totalCostByCategory.revenue   += row.revenue   ?? 0;
  }
  const finalCash = cashHistory[cashHistory.length - 1] ?? startBudget;
  const finalZ    = zHistory[zHistory.length - 1]    ?? startZ;
  return { cashHistory, zHistory, costBreakdown, totalCostByCategory, finalCash, finalZ };
}
