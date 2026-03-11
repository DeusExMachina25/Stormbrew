import React, { useState } from "react";
import { C, F, cl, fmt } from "../constants/tokens";
import { STRATEGIES, EMERGENCY_LEVERS } from "../constants/gameData";

function simulateStrategy({ orderRate, safetyStock, budget, z, weeks = 16, runs = 60, disruptions = [], demandMulti = 1 }) {
  const results = [];
  const rnd = (mn, mx) => Math.random() * (mx - mn) + mn;
  for (let r = 0; r < runs; r++) {
    let b = budget;
    let zv = z;
    let stockouts = 0;
    let totalCost = 0;
    let totalRevenue = 0;
    let bankrupt = false;
    const cashPath = [b];
    let inventory = orderRate * safetyStock * 10;
    for (let w = 0; w < weeks; w++) {
      const disrupted = disruptions.some(d => d.week === w) || Math.random() < 0.06;
      const deliveryQty = disrupted ? orderRate * (0.3 + Math.random() * 0.3) : orderRate * (0.9 + Math.random() * 0.2);
      inventory += deliveryQty;
      const demand = orderRate * demandMulti * (0.85 + Math.random() * 0.3);
      if (inventory >= demand) {
        inventory -= demand;
        const rev = demand * 8.5 * (0.9 + Math.random() * 0.2);
        totalRevenue += rev; b += rev;
      } else {
        stockouts++;
        const rev = inventory * 8.5;
        totalRevenue += rev; b += rev;
        inventory = 0;
      }
      const holdingCost = inventory * 0.8;
      const orderCost = deliveryQty * 4.2 + (disrupted ? rnd(1000, 3000) : 0);
      const opex = 1800 + rnd(-400, 800);
      totalCost += holdingCost + orderCost + opex;
      b -= (holdingCost + orderCost + opex);
      zv = cl(zv + (Math.random() - 0.52) * 0.11, 0.5, 4.0);
      if (zv < 1.23 || b < 0) { bankrupt = true; break; }
      cashPath.push(b);
    }
    results.push({ finalCash: b, bankrupt, stockouts, totalCost, totalRevenue, cashPath, finalZ: zv });
  }
  const sorted = results.map(r => r.finalCash).sort((a, b) => a - b);
  const p = pct => sorted[Math.floor(pct * runs / 100)] ?? sorted[sorted.length - 1];
  const pBankrupt = results.filter(r => r.bankrupt).length / runs;
  const avgStockouts = results.reduce((s, r) => s + r.stockouts, 0) / runs;
  const avgCost = results.reduce((s, r) => s + r.totalCost, 0) / runs;
  const avgRevenue = results.reduce((s, r) => s + r.totalRevenue, 0) / runs;
  const bandData = Array.from({ length: weeks + 1 }, (_, i) => {
    const vals = results.map(r => r.cashPath[Math.min(i, r.cashPath.length - 1)] ?? r.cashPath[r.cashPath.length - 1]).sort((a, b) => a - b);
    return { w: i, p5: vals[Math.floor(0.05 * vals.length)] ?? 0, p25: vals[Math.floor(0.25 * vals.length)] ?? 0, p50: vals[Math.floor(0.50 * vals.length)] ?? 0, p75: vals[Math.floor(0.75 * vals.length)] ?? 0, p95: vals[Math.floor(0.95 * vals.length)] ?? 0 };
  });
  return { pBankrupt, var95: p(5), median: p(50), p75: p(75), avgStockouts, avgCost, avgRevenue, bandData };
}

export default function StrategySimulator({ budget, z, onClose, currentStrategy, onStrategyChange, usedLevers, onLever, morale }) {
  const [customRate, setCustomRate] = useState(115);
  const [customStock, setCustomStock] = useState(15);
  const [simResults, setSimResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [activeStrats, setActiveStrats] = useState(["conservative", "balanced", "aggressive"]);
  const [selectedTab, setSelectedTab] = useState("compare");

  const runSim = () => {
    setRunning(true);
    setTimeout(() => {
      const disruptions = Math.random() > 0.5 ? [{ week: 3 }, { week: 8 }] : [{ week: 5 }];
      const results = {};
      STRATEGIES.forEach(s => {
        const rate = s.id === "custom" ? customRate : s.orderRate;
        const stock = s.id === "custom" ? customStock / 100 : s.safetyStock;
        if (!activeStrats.includes(s.id)) return;
        results[s.id] = simulateStrategy({ orderRate: rate, safetyStock: stock, budget, z, weeks: 16, runs: 80, disruptions });
      });
      setSimResults(results);
      setRunning(false);
    }, 600);
  };

  const W = 340, H = 160, p = { t: 10, r: 10, b: 26, l: 48 };
  const iW = W - p.l - p.r, iH = H - p.t - p.b;

  const renderChart = (results) => {
    const allVals = Object.values(results).flatMap(r => r.bandData.flatMap(d => [d.p5, d.p95]));
    const minY = Math.min(...allVals, 0);
    const maxY = Math.max(...allVals, budget * 1.1);
    const weeks = results[Object.keys(results)[0]].bandData.length;
    const scX = i => (i / (weeks - 1)) * iW;
    const scY = v => iH - cl((v - minY) / (maxY - minY), 0, 1) * iH;
    const line = (data, k) => data.map((d, i) => `${i === 0 ? "M" : "L"}${scX(i)},${scY(d[k])}`).join(" ");
    return (
      <svg width={W} height={H}>
        <g transform={`translate(${p.l},${p.t})`}>
          {[0, budget * 0.5, budget].map((v, i) => (
            <g key={i}>
              <line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.6} />
              <text x={-4} y={scY(v) + 4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>${Math.round(v / 1000)}k</text>
            </g>
          ))}
          <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.7} />
          {Object.entries(results).map(([sid, r]) => {
            const s = STRATEGIES.find(x => x.id === sid);
            if (!s) return null;
            return (
              <g key={sid}>
                <path d={line(r.bandData, "p50")} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" opacity={0.9} />
                <path d={[...r.bandData.map((d, i) => `${i === 0 ? "M" : "L"}${scX(i)},${scY(d.p25)}`), ...r.bandData.slice().reverse().map((d, i) => `L${scX(r.bandData.length - 1 - i)},${scY(d.p75)}`)].join(" ")} fill={s.color} fillOpacity={0.08} />
              </g>
            );
          })}
          {[0, 4, 8, 12, 16].map(i => i < weeks ? <text key={i} x={scX(i)} y={iH + 18} textAnchor="middle" fill={C.textDim} fontSize={8} fontFamily={F.mono}>W{i}</text> : null)}
        </g>
      </svg>
    );
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: C.panel, border: `1px solid ${C.borderHi}`, borderRadius: 16, width: "100%", maxWidth: 840, maxHeight: "90vh", overflowY: "auto", display: "flex", flexDirection: "column" }}>
        {/* Header */}
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
          <div>
            <div style={{ fontFamily: F.display, fontSize: 18, fontWeight: 700, color: C.textBright }}>🎛️ Strategy Simulator</div>
            <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, marginTop: 2, letterSpacing: 1 }}>COMPARE ORDERING POLICIES · MONTE CARLO · EMERGENCY LEVERS</div>
          </div>
          <button onClick={onClose} style={{ background: C.panel2, border: `1px solid ${C.border}`, color: C.textDim, padding: "6px 14px", borderRadius: 7, fontFamily: F.ui, fontSize: 12, cursor: "pointer" }}>✕ Close</button>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
          {[["compare", "📊 Compare Strategies"], ["levers", "🚨 Emergency Levers"], ["policy", "🔄 Change Policy"]].map(([id, label]) => (
            <button key={id} onClick={() => setSelectedTab(id)}
              style={{ padding: "10px 18px", background: "none", border: "none", borderBottom: `2px solid ${selectedTab === id ? C.blue : "transparent"}`, color: selectedTab === id ? C.blue : C.textDim, fontFamily: F.mono, fontSize: 11, cursor: "pointer", letterSpacing: 0.5 }}>
              {label}
            </button>
          ))}
        </div>

        <div style={{ padding: "16px 20px", flex: 1 }}>

          {/* COMPARE STRATEGIES */}
          {selectedTab === "compare" && (
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 16 }}>
                {STRATEGIES.map(s => {
                  const active = activeStrats.includes(s.id);
                  const isCurrent = currentStrategy === s.id;
                  return (
                    <div key={s.id} style={{ background: active ? `${s.color}12` : C.panel2, border: `1.5px solid ${active ? s.color : C.border}`, borderRadius: 10, padding: "12px 14px", cursor: "pointer", transition: "all 0.15s" }}
                      onClick={() => setActiveStrats(prev => prev.includes(s.id) ? prev.filter(x => x !== s.id) : [...prev, s.id])}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <span style={{ fontSize: 18 }}>{s.icon}</span>
                          <div>
                            <div style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: active ? s.color : C.textDim }}>{s.label}</div>
                            {isCurrent && <div style={{ fontSize: 9, fontFamily: F.mono, color: C.green, letterSpacing: 1 }}>● CURRENT POLICY</div>}
                          </div>
                        </div>
                        <div style={{ width: 16, height: 16, borderRadius: 4, background: active ? s.color : C.border, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fff", flexShrink: 0 }}>
                          {active ? "✓" : ""}
                        </div>
                      </div>
                      {s.id === "custom" ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <div>
                            <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, marginBottom: 3 }}>ORDER RATE: {customRate}/wk</div>
                            <input type="range" min={80} max={200} value={customRate} onChange={e => setCustomRate(+e.target.value)} style={{ width: "100%", accentColor: s.color }} onClick={e => e.stopPropagation()} />
                          </div>
                          <div>
                            <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, marginBottom: 3 }}>SAFETY STOCK: {customStock}%</div>
                            <input type="range" min={5} max={40} value={customStock} onChange={e => setCustomStock(+e.target.value)} style={{ width: "100%", accentColor: s.color }} onClick={e => e.stopPropagation()} />
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: "flex", gap: 8 }}>
                          <span style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, background: C.panel, padding: "2px 7px", borderRadius: 4 }}>{s.orderRate}/wk</span>
                          <span style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, background: C.panel, padding: "2px 7px", borderRadius: 4 }}>{(s.safetyStock * 100).toFixed(0)}% buffer</span>
                        </div>
                      )}
                      <div style={{ fontSize: 10, fontFamily: F.ui, color: C.textDim, marginTop: 5, lineHeight: 1.4 }}>{s.desc}</div>
                    </div>
                  );
                })}
              </div>

              <button onClick={runSim} disabled={running || activeStrats.length === 0}
                style={{ width: "100%", background: running ? C.panel2 : C.blueD, color: running ? C.textDim : C.textBright, border: `1px solid ${running ? C.border : C.blue}`, padding: "10px", borderRadius: 8, fontFamily: F.ui, fontSize: 13, fontWeight: 700, cursor: running ? "not-allowed" : "pointer", marginBottom: 16, transition: "all 0.2s" }}>
                {running ? "⏳ Running 80 simulations per strategy…" : "▶ Simulate All Selected Strategies"}
              </button>

              {simResults && (
                <div>
                  <div style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 10, padding: "14px", marginBottom: 14 }}>
                    <div style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: C.textBright, marginBottom: 10 }}>Cash Flow Trajectories (median + IQR band)</div>
                    <div style={{ display: "flex", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
                      {Object.keys(simResults).map(sid => {
                        const s = STRATEGIES.find(x => x.id === sid);
                        return <div key={sid} style={{ display: "flex", gap: 4, alignItems: "center" }}><div style={{ width: 20, height: 3, background: s.color, borderRadius: 2 }} /><span style={{ fontSize: 9, fontFamily: F.mono, color: s.color }}>{s.label}</span></div>;
                      })}
                    </div>
                    {renderChart(simResults)}
                  </div>

                  <div style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: C.textBright, marginBottom: 8 }}>Side-by-Side Comparison</div>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: F.mono, fontSize: 11 }}>
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                          <th style={{ padding: "8px 12px", textAlign: "left", color: C.textDim, fontWeight: 600, fontSize: 10 }}>METRIC</th>
                          {Object.keys(simResults).map(sid => {
                            const s = STRATEGIES.find(x => x.id === sid);
                            return <th key={sid} style={{ padding: "8px 12px", textAlign: "center", color: s.color, fontWeight: 700 }}>{s.icon} {s.label}</th>;
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { label: "💸 Avg Total Cost", key: "avgCost", fmt: v => `$${Math.round(v / 1000)}k`, better: "min" },
                          { label: "💰 Median Cash End", key: "median", fmt: v => `$${Math.round(v / 1000)}k`, better: "max" },
                          { label: "📉 VaR (5th pct)", key: "var95", fmt: v => `$${Math.round(v / 1000)}k`, better: "max" },
                          { label: "🚫 Avg Stockouts", key: "avgStockouts", fmt: v => `${v.toFixed(1)}/run`, better: "min" },
                          { label: "💀 Bankruptcy Risk", key: "pBankrupt", fmt: v => `${(v * 100).toFixed(0)}%`, better: "min" },
                          { label: "📈 Avg Revenue", key: "avgRevenue", fmt: v => `$${Math.round(v / 1000)}k`, better: "max" },
                        ].map(row => {
                          const vals = Object.entries(simResults).map(([sid, r]) => ({ sid, v: r[row.key] }));
                          const best = row.better === "min" ? Math.min(...vals.map(x => x.v)) : Math.max(...vals.map(x => x.v));
                          return (
                            <tr key={row.label} style={{ borderBottom: `1px solid ${C.border}` }}>
                              <td style={{ padding: "7px 12px", color: C.textDim, fontSize: 10 }}>{row.label}</td>
                              {vals.map(({ sid, v }) => {
                                const s = STRATEGIES.find(x => x.id === sid);
                                const isBest = Math.abs(v - best) < 0.001;
                                return <td key={sid} style={{ padding: "7px 12px", textAlign: "center", color: isBest ? s.color : C.text, fontWeight: isBest ? 700 : 400, background: isBest ? `${s.color}10` : "none" }}>{row.fmt(v)}{isBest ? " ★" : ""}</td>;
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ marginTop: 12, background: `${C.blue}10`, border: `1px solid ${C.blue}33`, borderRadius: 8, padding: "10px 12px" }}>
                    <div style={{ fontSize: 11, fontFamily: F.mono, color: C.blue, marginBottom: 4 }}>💡 KEY INSIGHT</div>
                    <div style={{ fontSize: 12, fontFamily: F.ui, color: C.text, lineHeight: 1.6 }}>
                      The Conservative strategy costs more in normal times but has significantly fewer stockouts and lower bankruptcy risk during disruptions. The Aggressive strategy maximises revenue in calm conditions but is fragile under simultaneous shocks.
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* EMERGENCY LEVERS */}
          {selectedTab === "levers" && (
            <div>
              <div style={{ fontSize: 12, fontFamily: F.ui, color: C.text, lineHeight: 1.6, marginBottom: 14, background: `${C.amber}10`, border: `1px solid ${C.amber}33`, borderRadius: 8, padding: "10px 12px" }}>
                ⚡ Emergency levers can be pulled at any time during the simulation. They have immediate effects on cash, Z-Score, and morale. One-time levers cannot be reused.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {EMERGENCY_LEVERS.map(lev => {
                  const used = usedLevers.includes(lev.id) && lev.oneTime;
                  return (
                    <div key={lev.id} style={{ background: used ? C.panel : C.panel2, border: `1.5px solid ${used ? C.border : C.borderHi}`, borderRadius: 10, padding: "12px 14px", opacity: used ? 0.45 : 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <span style={{ fontSize: 20 }}>{lev.icon}</span>
                          <div style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, color: C.textBright }}>{lev.label}</div>
                        </div>
                        {lev.oneTime && <span style={{ fontSize: 9, fontFamily: F.mono, color: C.orange, background: C.orangeDim, padding: "2px 5px", borderRadius: 3 }}>ONE-TIME</span>}
                      </div>
                      <div style={{ fontSize: 11, fontFamily: F.ui, color: C.textDim, lineHeight: 1.45, marginBottom: 8 }}>{lev.desc}</div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                        <span style={{ fontSize: 10, fontFamily: F.mono, color: lev.cost < 0 ? C.green : C.red, background: lev.cost < 0 ? C.greenDim : C.redDim, padding: "2px 7px", borderRadius: 4 }}>
                          {lev.cost < 0 ? `+${fmt(Math.abs(lev.cost))}` : `−${fmt(lev.cost)}`}
                        </span>
                        <span style={{ fontSize: 10, fontFamily: F.mono, color: lev.zDelta >= 0 ? C.green : C.red, background: C.panel, padding: "2px 7px", borderRadius: 4 }}>ζ {lev.zDelta >= 0 ? "+" : ""}{lev.zDelta.toFixed(2)}</span>
                        {lev.moraleHit && <span style={{ fontSize: 10, fontFamily: F.mono, color: C.amber, background: C.amberDim, padding: "2px 7px", borderRadius: 4 }}>morale −{lev.moraleHit}</span>}
                        {lev.revenueGain && <span style={{ fontSize: 10, fontFamily: F.mono, color: C.green, background: C.greenDim, padding: "2px 7px", borderRadius: 4 }}>+${lev.revenueGain / 1000}k rev</span>}
                      </div>
                      <button disabled={used} onClick={() => onLever(lev)}
                        style={{ width: "100%", background: used ? C.border : C.blueD, color: used ? C.textDim : C.textBright, border: "none", padding: "7px", borderRadius: 6, fontFamily: F.ui, fontSize: 11, fontWeight: 700, cursor: used ? "not-allowed" : "pointer" }}>
                        {used ? "✓ Already Used" : "⚡ Pull Lever"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* CHANGE POLICY */}
          {selectedTab === "policy" && (
            <div>
              <div style={{ fontSize: 12, fontFamily: F.ui, color: C.text, lineHeight: 1.6, marginBottom: 14, background: `${C.teal}10`, border: `1px solid ${C.teal}33`, borderRadius: 8, padding: "10px 12px" }}>
                🔄 Your ordering policy can be changed at any point in response to events. The new policy takes effect on the next simulation week. Changes have transition costs.
              </div>
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 10 }}>CURRENT POLICY</div>
                {(() => {
                  const s = STRATEGIES.find(x => x.id === currentStrategy) || STRATEGIES[1];
                  return (
                    <div style={{ background: `${s.color}15`, border: `2px solid ${s.color}`, borderRadius: 10, padding: "12px 16px", display: "flex", gap: 12, alignItems: "center" }}>
                      <span style={{ fontSize: 28 }}>{s.icon}</span>
                      <div>
                        <div style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 700, color: s.color }}>{s.label}</div>
                        <div style={{ fontSize: 11, fontFamily: F.ui, color: C.text }}>{s.desc}</div>
                        {s.orderRate && <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, marginTop: 4 }}>{s.orderRate} units/week · {(s.safetyStock * 100).toFixed(0)}% safety buffer</div>}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 10 }}>SWITCH TO</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {STRATEGIES.filter(s => s.id !== currentStrategy).map(s => {
                  const transitionCost = s.orderRate < (STRATEGIES.find(x => x.id === currentStrategy)?.orderRate || 120) ? 1200 : 800;
                  return (
                    <div key={s.id} style={{ background: C.panel2, border: `1px solid ${C.borderHi}`, borderRadius: 10, padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", gap: 10, alignItems: "center", flex: 1 }}>
                        <span style={{ fontSize: 22 }}>{s.icon}</span>
                        <div>
                          <div style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: s.color }}>{s.label}</div>
                          <div style={{ fontSize: 11, fontFamily: F.ui, color: C.textDim }}>{s.desc}</div>
                          <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, marginTop: 2 }}>Transition cost: <span style={{ color: C.amber }}>${transitionCost.toLocaleString()}</span></div>
                        </div>
                      </div>
                      <button onClick={() => onStrategyChange(s.id, transitionCost)}
                        style={{ background: s.color, color: "#fff", border: "none", padding: "8px 16px", borderRadius: 7, fontFamily: F.ui, fontSize: 12, fontWeight: 700, cursor: "pointer", flexShrink: 0 }}>
                        Switch →
                      </button>
                    </div>
                  );
                })}
              </div>

              <div style={{ marginTop: 14, background: `${C.purple}10`, border: `1px solid ${C.purple}33`, borderRadius: 8, padding: "10px 12px" }}>
                <div style={{ fontSize: 11, fontFamily: F.mono, color: C.purple, marginBottom: 4 }}>💡 POLICY CHANGE TACTICS</div>
                <div style={{ fontSize: 12, fontFamily: F.ui, color: C.text, lineHeight: 1.65 }}>
                  Switch to <span style={{ color: C.blue, fontWeight: 700 }}>Conservative</span> before a known disruption window. Switch to <span style={{ color: C.orange, fontWeight: 700 }}>Aggressive</span> during stable periods to preserve cash. <span style={{ color: C.purple, fontWeight: 700 }}>Custom</span> lets you fine-tune for specific scenarios.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
