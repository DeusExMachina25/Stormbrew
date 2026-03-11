import { cl, rnd } from "../constants/tokens";

// ─── Constants ────────────────────────────────────────────────────────────────

export const PRODUCTS = {
  kegs: {
    demandMu: 100,        // units / week
    demandSigma: 50,
    leadTime: 2,          // weeks
    orderCost: 10,        // $ / unit
    holdingCost: 2,       // $ / unit / week
    stockoutPenalty: 20,  // $ / missed unit
  },
  bottles: {
    demandMu: 1000,
    demandSigma: 500,
    leadTime: 1,
    orderCost: 10,
    holdingCost: 2,
    stockoutPenalty: 20,
  },
};

export const HOPS = {
  leadTime: 4,        // weeks (≈ 1 month)
  kgPerKeg: 5,
  kgPerBottle: 0.05,
  costPerKg: 8,       // $ / kg
};

export const BUDGET = 100_000; // $
export const HORIZONS = [12, 26, 52]; // weeks — metrics snapshotted at each

// ─── Math helpers ─────────────────────────────────────────────────────────────

/** Box-Muller: sample from N(μ, σ), clamped ≥ 0. */
function sampleNormal(mu, sigma) {
  const u1 = Math.random();
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(0, mu + sigma * z);
}

/** Inverse normal CDF — Peter Acklam's rational approximation. */
function normInvCDF(p) {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
              1.383577518672690e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
              6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
             -2.549732539343734,    4.374664141464968,      2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425, pHigh = 1 - pLow;
  let q, r;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) /
           ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  } else if (p <= pHigh) {
    q = p - 0.5; r = q * q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q /
           (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) /
            ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
}

// ─── Analytical helpers ────────────────────────────────────────────────────────

export function computeEOQ(product) {
  const { demandMu, orderCost, holdingCost } = PRODUCTS[product];
  return Math.round(Math.sqrt((2 * demandMu * 52 * orderCost) / holdingCost));
}

export function computeSafetyStock(product, serviceLevel = 0.95) {
  const { demandSigma, leadTime } = PRODUCTS[product];
  return Math.round(normInvCDF(serviceLevel) * demandSigma * Math.sqrt(leadTime));
}

export function computeROP(product, serviceLevel = 0.95) {
  const { demandMu, leadTime } = PRODUCTS[product];
  return Math.round(demandMu * leadTime + computeSafetyStock(product, serviceLevel));
}

// ─── Snapshot helper ──────────────────────────────────────────────────────────

/** Build a summary object from running accumulators at a given horizon week. */
function buildSnapshot(acc, weeks) {
  const totalCost = acc.orderingCost + acc.holdingCost + acc.stockoutCost;
  const fillRate  = acc.unitsSold / (acc.unitsSold + acc.unitsStockout || 1);
  return {
    weeks,
    totalCost:          Math.round(totalCost),
    orderingCost:       Math.round(acc.orderingCost),
    holdingCost:        Math.round(acc.holdingCost),
    stockoutCost:       Math.round(acc.stockoutCost),
    fillRate:           Math.round(fillRate * 10000) / 100,           // %
    unitsSold:          acc.unitsSold,
    unitsStockout:      acc.unitsStockout,
    budgetRemaining:    Math.round(acc.budget),
    budgetUsed:         Math.round(BUDGET - acc.budget),
    kegsSold:           acc.kegsSold,
    kegsStockout:       acc.kegsStockout,
    kegFillRate:        Math.round(acc.kegsSold / (acc.kegsSold + acc.kegsStockout || 1) * 10000) / 100,
    bottlesSold:        acc.bottlesSold,
    bottlesStockout:    acc.bottlesStockout,
    bottleFillRate:     Math.round(acc.bottlesSold / (acc.bottlesSold + acc.bottlesStockout || 1) * 10000) / 100,
    inventoryKegs:      acc.inventoryKegs,
    inventoryBottles:   acc.inventoryBottles,
    inventoryHopsKg:    Math.round(acc.inventoryHops * 10) / 10,
  };
}

// ─── Band data helper ─────────────────────────────────────────────────────────

/**
 * Given an array of per-run budget paths (each a week-indexed array),
 * compute p5/p25/p50/p75/p95 percentile bands at every week index.
 *
 * @param {number[][]} paths  - Array of budget paths, one per Monte Carlo run
 * @param {number}     weeks  - Total simulation weeks
 * @returns {{ w, p5, p25, p50, p75, p95 }[]}
 */
function buildBandData(paths, weeks) {
  return Array.from({ length: weeks + 1 }, (_, i) => {
    const vals = paths
      .map(path => path[Math.min(i, path.length - 1)] ?? path[path.length - 1])
      .sort((a, b) => a - b);
    return {
      w:   i,
      p5:  vals[Math.floor(0.05 * vals.length)] ?? 0,
      p25: vals[Math.floor(0.25 * vals.length)] ?? 0,
      p50: vals[Math.floor(0.50 * vals.length)] ?? 0,
      p75: vals[Math.floor(0.75 * vals.length)] ?? 0,
      p95: vals[Math.floor(0.95 * vals.length)] ?? 0,
    };
  });
}

// ─── Single-run simulation ────────────────────────────────────────────────────

/**
 * Run one stochastic simulation for `weeks` weeks.
 *
 * @param {number} orderKegs
 * @param {number} orderBottles
 * @param {number} initialZ       - Starting Altman Z-Score
 * @param {number} serviceLevel
 * @param {number} weeks
 * @returns {{ horizonSnapshots, weeklyData, finalBudget, finalZ, bankrupt, budgetPath }}
 */
function runSingleSimulation(orderKegs, orderBottles, initialZ, serviceLevel, weeks) {
  const ropKegs    = computeROP("kegs",    serviceLevel);
  const ropBottles = computeROP("bottles", serviceLevel);

  const hopsDemandPerWeek =
    PRODUCTS.kegs.demandMu    * HOPS.kgPerKeg +
    PRODUCTS.bottles.demandMu * HOPS.kgPerBottle;

  // ── Mutable state ──
  let inventoryKegs    = 150;   // INITIAL_INVENTORY.kegs
  let inventoryBottles = 500;   // INITIAL_INVENTORY.bottles
  let inventoryHops    = hopsDemandPerWeek * 4;
  let budget           = BUDGET;
  let zv               = initialZ;
  let bankrupt         = false;

  const pipelineKegs    = [];
  const pipelineBottles = [];
  const pipelineHops    = [];

  const acc = {
    orderingCost: 0, holdingCost: 0, stockoutCost: 0,
    unitsSold: 0, unitsStockout: 0,
    kegsSold: 0, kegsStockout: 0,
    bottlesSold: 0, bottlesStockout: 0,
    budget,
    inventoryKegs, inventoryBottles, inventoryHops,
  };

  const horizonSnapshots = {};
  const weeklyData       = [];
  const budgetPath       = [budget];

  for (let w = 1; w <= weeks; w++) {

    // 1 ─ Receive arrivals ─────────────────────────────────────────────────────
    for (const p of pipelineKegs.filter(p => p.arrivesAt === w))    inventoryKegs    += p.amount;
    for (const p of pipelineBottles.filter(p => p.arrivesAt === w)) inventoryBottles += p.amount;
    for (const p of pipelineHops.filter(p => p.arrivesAt === w))    inventoryHops    += p.amount;

    // 2 ─ Sample demand ────────────────────────────────────────────────────────
    const demandKegs    = Math.round(sampleNormal(PRODUCTS.kegs.demandMu,    PRODUCTS.kegs.demandSigma));
    const demandBottles = Math.round(sampleNormal(PRODUCTS.bottles.demandMu, PRODUCTS.bottles.demandSigma));

    // 3 ─ Hops production gate ─────────────────────────────────────────────────
    const hopsNeeded = demandKegs * HOPS.kgPerKeg + demandBottles * HOPS.kgPerBottle;
    const hopsFrac   = hopsNeeded > 0 ? Math.min(1, inventoryHops / hopsNeeded) : 1;
    inventoryHops   -= Math.min(inventoryHops, hopsNeeded * hopsFrac);

    const producibleKegs    = Math.floor(demandKegs    * hopsFrac);
    const producibleBottles = Math.floor(demandBottles * hopsFrac);

    // 4 ─ Fulfil demand ────────────────────────────────────────────────────────
    const soldKegs    = Math.min(inventoryKegs,    producibleKegs);
    const soldBottles = Math.min(inventoryBottles, producibleBottles);
    const shortKegs    = demandKegs    - soldKegs;
    const shortBottles = demandBottles - soldBottles;
    inventoryKegs    -= soldKegs;
    inventoryBottles -= soldBottles;

    // 5 ─ Weekly costs & Revenue ───────────────────────────────────────────────
    const wRevenue  = soldKegs * 150 + soldBottles * 15;
    const wStockout = shortKegs * PRODUCTS.kegs.stockoutPenalty
                    + shortBottles * PRODUCTS.bottles.stockoutPenalty;
    const wHolding  = inventoryKegs * PRODUCTS.kegs.holdingCost
                    + inventoryBottles * PRODUCTS.bottles.holdingCost;

    // 6 ─ Place replenishment orders if position < ROP ─────────────────────────
    let wOrdering = 0;

    const pendingKegs    = pipelineKegs.filter(p => p.arrivesAt > w).reduce((s, p) => s + p.amount, 0);
    const pendingBottles = pipelineBottles.filter(p => p.arrivesAt > w).reduce((s, p) => s + p.amount, 0);

    if (inventoryKegs + pendingKegs < ropKegs && orderKegs > 0) {
      const cost = orderKegs * PRODUCTS.kegs.orderCost;
      if (budget >= cost) { budget -= cost; wOrdering += cost; pipelineKegs.push({ amount: orderKegs, arrivesAt: w + PRODUCTS.kegs.leadTime }); }
    }

    if (inventoryBottles + pendingBottles < ropBottles && orderBottles > 0) {
      const cost = orderBottles * PRODUCTS.bottles.orderCost;
      if (budget >= cost) { budget -= cost; wOrdering += cost; pipelineBottles.push({ amount: orderBottles, arrivesAt: w + PRODUCTS.bottles.leadTime }); }
    }

    // Hops: reorder when < 2 weeks of expected usage remain
    if (inventoryHops < hopsDemandPerWeek * 2) {
      const hopsQty  = hopsDemandPerWeek * 8;
      const hopsCost = hopsQty * HOPS.costPerKg;
      if (budget >= hopsCost) {
        budget -= hopsCost;
        pipelineHops.push({ amount: hopsQty, arrivesAt: w + HOPS.leadTime });
      }
    }

    // 7 ─ Apply costs & revenue to budget ──────────────────────────────────────
    budget += wRevenue;
    budget -= wHolding + wStockout;

    // 8 ─ Update Altman Z-Score ────────────────────────────────────────────────
    if (budget < BUDGET) {
      // Drift: small random walk biased slightly negative (±0.11/week)
      zv = cl(zv + (Math.random() - 0.52) * 0.11, 0.5, 4.0);
    }

    // 9 ─ Bankruptcy check ─────────────────────────────────────────────────────
    if (zv < 1.23 || budget < 0) { bankrupt = true; break; }

    // 10 ─ Accumulate ──────────────────────────────────────────────────────────
    acc.orderingCost    += wOrdering;
    acc.holdingCost     += wHolding;
    acc.stockoutCost    += wStockout;
    acc.unitsSold       += soldKegs + soldBottles;
    acc.unitsStockout   += shortKegs + shortBottles;
    acc.kegsSold        += soldKegs;
    acc.kegsStockout    += shortKegs;
    acc.bottlesSold     += soldBottles;
    acc.bottlesStockout += shortBottles;
    acc.budget           = budget;
    acc.inventoryKegs    = inventoryKegs;
    acc.inventoryBottles = inventoryBottles;
    acc.inventoryHops    = inventoryHops;

    budgetPath.push(budget);

    // 11 ─ Weekly row ──────────────────────────────────────────────────────────
    weeklyData.push({
      week: w,
      inventoryKegs,
      inventoryBottles,
      inventoryHopsKg:    Math.round(inventoryHops * 10) / 10,
      demandKegs,
      demandBottles,
      soldKegs,
      soldBottles,
      shortKegs,
      shortBottles,
      weeklyOrderingCost: Math.round(wOrdering),
      weeklyHoldingCost:  Math.round(wHolding),
      weeklyStockoutCost: Math.round(wStockout),
      weeklyTotalCost:    Math.round(wOrdering + wHolding + wStockout),
      budgetRemaining:    Math.round(budget),
      altmanZ:            Math.round(zv * 100) / 100,
    });

    // 12 ─ Snapshot at horizon checkpoints ─────────────────────────────────────
    if (HORIZONS.includes(w)) {
      horizonSnapshots[w] = buildSnapshot({ ...acc }, w);
    }
  }

  return { horizonSnapshots, weeklyData, finalBudget: budget, finalZ: zv, bankrupt, budgetPath };
}

// ─── Core Monte Carlo wrapper ─────────────────────────────────────────────────

/**
 * Run `runs` independent simulations and aggregate results into:
 *   - horizon snapshots (median across runs)
 *   - percentile band data for the budget path
 *   - bankruptcy probability, VaR95, median, p75
 *
 * @param {number} orderKegs
 * @param {number} orderBottles
 * @param {number} initialZ        - Starting Altman Z-Score (default 2.5 = safe zone)
 * @param {number} serviceLevel
 * @param {number} weeks
 * @param {number} runs
 * @returns {{ horizons, weeklyData, bandData, pBankrupt, var95, median, p75,
 *             avgFinalZ, recommendations, budgetWarning, inputs }}
 */
function runSimulation(orderKegs, orderBottles, initialZ, serviceLevel, weeks, runs) {
  const allResults   = [];
  const budgetPaths  = [];

  // Representative single run for weeklyData (the median-budget run is selected after)
  let representativeRun = null;

  for (let i = 0; i < runs; i++) {
    const result = runSingleSimulation(orderKegs, orderBottles, initialZ, serviceLevel, weeks);
    allResults.push(result);
    budgetPaths.push(result.budgetPath);
  }

  // ── Aggregate final budgets for VaR / percentile stats ──
  const finalBudgets = allResults.map(r => r.finalBudget).sort((a, b) => a - b);
  const pct = p => finalBudgets[Math.floor(p * runs / 100)] ?? finalBudgets[finalBudgets.length - 1];

  const pBankrupt = allResults.filter(r => r.bankrupt).length / runs;
  const var95     = pct(5);
  const median    = pct(50);
  const p75       = pct(75);
  const avgFinalZ = allResults.reduce((s, r) => s + r.finalZ, 0) / runs;

  // ── Pick the run whose final budget is closest to the median for weeklyData ──
  const medianBudget = median;
  representativeRun  = allResults.reduce((best, r) =>
    Math.abs(r.finalBudget - medianBudget) < Math.abs(best.finalBudget - medianBudget) ? r : best
  );

  // ── Aggregate horizon snapshots (median numeric values across runs) ──
  const horizons = {};
  for (const w of HORIZONS.filter(h => h <= weeks)) {
    const snaps = allResults
      .map(r => r.horizonSnapshots[w])
      .filter(Boolean);
    if (!snaps.length) continue;

    // For each numeric key, take the median across all runs
    const keys = Object.keys(snaps[0]);
    const aggregated = { weeks: w };
    for (const key of keys) {
      if (key === "weeks") continue;
      const vals = snaps.map(s => s[key]).filter(v => typeof v === "number").sort((a, b) => a - b);
      aggregated[key] = vals[Math.floor(vals.length / 2)] ?? 0;
    }
    horizons[w] = aggregated;
  }

  return {
    /**
     * horizons — median KPIs at weeks 12, 26, 52 across all Monte Carlo runs.
     * Keys: totalCost, fillRate, kegFillRate, bottleFillRate,
     *       unitsSold, unitsStockout, budgetRemaining, budgetUsed,
     *       inventoryKegs, inventoryBottles, inventoryHopsKg, …
     */
    horizons,

    /** Week-by-week time series from the median-budget representative run. */
    weeklyData: representativeRun.weeklyData,

    /**
     * bandData — budget percentile bands across all runs, one entry per week.
     * Each entry: { w, p5, p25, p50, p75, p95 }
     */
    bandData: buildBandData(budgetPaths, weeks),

    /** Fraction of runs that ended in bankruptcy (Z < 1.23 or budget < 0). */
    pBankrupt,

    /** 5th-percentile final budget (Value-at-Risk proxy). */
    var95,

    /** 50th-percentile final budget across all runs. */
    median,

    /** 75th-percentile final budget across all runs. */
    p75,

    /** Average final Altman Z-Score across all runs. */
    avgFinalZ: Math.round(avgFinalZ * 100) / 100,

    /** Analytical reference values — not simulation-dependent. */
    recommendations: {
      kegs:    { eoq: computeEOQ("kegs"),    safetyStock: computeSafetyStock("kegs"),    rop: computeROP("kegs") },
      bottles: { eoq: computeEOQ("bottles"), safetyStock: computeSafetyStock("bottles"), rop: computeROP("bottles") },
    },

    /** Budget warning if the median run exhausted the budget. */
    budgetWarning: median < 0
      ? `⚠️  Median projected spend exceeds starting budget ($${BUDGET.toLocaleString()}).`
      : null,

    /** Echo inputs for convenience. */
    inputs: { orderKegs, orderBottles, initialZ, serviceLevel, runs, weeks, budget: BUDGET },
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * evaluate(orderKegs, orderBottles, options?)
 * -------------------------------------------
 * Main entry point.
 *
 * Runs a Monte Carlo simulation (`runs` independent draws of stochastic demand)
 * and returns aggregated metrics at 12-week, 26-week, and 52-week horizons,
 * alongside percentile band data and financial distress indicators.
 *
 * @param {number} orderKegs      - Batch size when restocking kegs
 * @param {number} orderBottles   - Batch size when restocking bottles
 * @param {object} [options]
 * @param {number} [options.initialZ=2.5]        - Starting Altman Z-Score (>2.99 safe, 1.23–2.99 grey, <1.23 distress)
 * @param {number} [options.serviceLevel=0.95]   - Target service level for ROP calculation
 * @param {number} [options.weeks=52]            - Simulation horizon in weeks
 * @param {number} [options.runs=100]            - Number of Monte Carlo runs
 * @returns {EvaluationResult}
 *
 * @example
 * const result = evaluate(200, 2000, { initialZ: 2.8, runs: 200 });
 *
 * result.horizons[12]   // → median KPIs after 12 weeks
 * result.horizons[52]   // → median KPIs after 52 weeks
 * result.bandData       // → [{ w, p5, p25, p50, p75, p95 }, ...] budget bands
 * result.pBankrupt      // → e.g. 0.04 (4% of runs went bankrupt)
 * result.var95          // → 5th-percentile final budget
 * result.avgFinalZ      // → average Altman Z-Score at end of simulation
 */
export function evaluate(orderKegs, orderBottles, {
  initialZ     = 2.5,
  serviceLevel = 0.95,
  weeks        = 52,
  runs         = 100,
} = {}) {
  if (typeof orderKegs    !== "number" || orderKegs    < 0) throw new Error("orderKegs must be a non-negative number.");
  if (typeof orderBottles !== "number" || orderBottles < 0) throw new Error("orderBottles must be a non-negative number.");
  if (typeof initialZ     !== "number" || initialZ < 0.5 || initialZ > 4.0) throw new Error("initialZ must be between 0.5 and 4.0.");
  if (runs < 1)  throw new Error("runs must be at least 1.");
  if (weeks < 1) throw new Error("weeks must be at least 1.");

  return runSimulation(orderKegs, orderBottles, initialZ, serviceLevel, weeks, runs);
}

// ─── CommonJS / browser interop ───────────────────────────────────────────────

if (typeof module !== "undefined" && module.exports) {
  module.exports = { evaluate, PRODUCTS, HOPS, BUDGET, HORIZONS, computeEOQ, computeSafetyStock, computeROP };
} else if (typeof window !== "undefined") {
  window.BrewerySupplyChain = { evaluate, PRODUCTS, HOPS, BUDGET, HORIZONS, computeEOQ, computeSafetyStock, computeROP };
}

// ─── Demo (node brewerySupplyChain.js) ────────────────────────────────────────

if (typeof require !== "undefined" && require.main === module) {
  const readline = require("readline");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = q => new Promise(res => rl.question(q, res));

  (async () => {
    const orderKegs    = Math.max(0, parseInt(await ask("Enter order quantity for kegs: "),    10) || 0);
    const orderBottles = Math.max(0, parseInt(await ask("Enter order quantity for bottles: "), 10) || 0);
    const initialZ     = parseFloat(await ask("Enter starting Altman Z-Score (0.5–4.0, default 2.5): ")) || 2.5;
    const runs         = parseInt(await ask("Number of Monte Carlo runs (default 100): "), 10) || 100;
    rl.close();

    const result = evaluate(orderKegs, orderBottles, { initialZ, runs });

    console.log("\n╔══════════════════════════════════════════════════╗");
    console.log("║   BREWERY SUPPLY CHAIN — Monte Carlo DEMO       ║");
    console.log("╚══════════════════════════════════════════════════╝");
    console.log(`\nInputs:  orderKegs=${orderKegs}  orderBottles=${orderBottles}  initialZ=${initialZ}  runs=${runs}\n`);

    console.log("─── Financial Risk ───────────────────────────────────");
    console.log(`  Bankruptcy probability   ${(result.pBankrupt * 100).toFixed(1)}%`);
    console.log(`  VaR 95 (5th pct budget)  $${Math.round(result.var95).toLocaleString()}`);
    console.log(`  Median final budget      $${Math.round(result.median).toLocaleString()}`);
    console.log(`  Avg final Altman Z       ${result.avgFinalZ}`);
    if (result.budgetWarning) console.log(`\n  ${result.budgetWarning}`);

    console.log("");
    for (const w of HORIZONS) {
      const h = result.horizons[w];
      if (!h) continue;
      const label = w === 12 ? "Q1 (12 wks)" : w === 26 ? "H1 (26 wks)" : "Full year (52 wks)";
      console.log(`─── ${label} ${"─".repeat(37 - label.length)}`);
      console.log(`  Total cost (median)  $${h.totalCost.toLocaleString().padStart(10)}   (ordering $${h.orderingCost.toLocaleString()} | holding $${h.holdingCost.toLocaleString()} | stockout $${h.stockoutCost.toLocaleString()})`);
      console.log(`  Fill rate            ${String(h.fillRate).padStart(6)}%          (kegs ${h.kegFillRate}% | bottles ${h.bottleFillRate}%)`);
      console.log(`  Units sold           ${String(h.unitsSold).padStart(8)}          (stockouts: ${h.unitsStockout})`);
      console.log(`  Inventory end        kegs ${h.inventoryKegs} | bottles ${h.inventoryBottles} | hops ${h.inventoryHopsKg} kg`);
      console.log(`  Budget remaining     $${h.budgetRemaining.toLocaleString()}\n`);
    }

    console.log("─── Analytical Recommendations ───────────────────────");
    const rec = result.recommendations;
    console.log(`  Kegs    EOQ ${rec.kegs.eoq}  |  Safety stock ${rec.kegs.safetyStock}  |  ROP ${rec.kegs.rop}`);
    console.log(`  Bottles EOQ ${rec.bottles.eoq}  |  Safety stock ${rec.bottles.safetyStock}  |  ROP ${rec.bottles.rop}`);
  })();
}
