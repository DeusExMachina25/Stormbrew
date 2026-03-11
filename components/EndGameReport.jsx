import React, { useState } from "react";
import { C, F } from "../constants/tokens";
import { fmt$ } from "../utils/analyticsEngine";

/* ═══════════════════════════════════════════════════
   SANKEY DIAGRAM
═══════════════════════════════════════════════════ */
function SankeyDiagram({ timeline, budget }) {
  const W = 680, H = 340;
  const { costBreakdown, totalCostByCategory } = timeline;
  const categories = [
    { id: "start",   label: `Starting\n${fmt$(budget)}`,                              value: budget,                              color: C.blue },
    { id: "revenue", label: `Revenue\n${fmt$(totalCostByCategory.revenue)}`,           value: totalCostByCategory.revenue,          color: C.green },
    { id: "opex",    label: `Opex\n${fmt$(totalCostByCategory.opex)}`,                 value: totalCostByCategory.opex,             color: C.red },
    { id: "orders",  label: `Orders\n${fmt$(totalCostByCategory.orderCost)}`,          value: totalCostByCategory.orderCost,        color: C.orange },
    { id: "holding", label: `Holding\n${fmt$(totalCostByCategory.holding)}`,           value: totalCostByCategory.holding,          color: C.amber },
    { id: "crisis",  label: `Crisis\n${fmt$(totalCostByCategory.crisisCost)}`,         value: totalCostByCategory.crisisCost,       color: C.purple },
    { id: "end",     label: `Final Cash\n${fmt$(timeline.finalCash)}`,                 value: Math.max(0, timeline.finalCash),      color: timeline.finalCash > budget * 0.5 ? C.teal : C.red },
  ];

  const leftNodes = [categories[0], categories[1]];
  const rightNodes = [categories[2], categories[3], categories[4], categories[5], categories[6]];
  const totalRight = rightNodes.reduce((s, n) => s + n.value, 0);
  const maxVal = Math.max(leftNodes.reduce((s, n) => s + n.value, 0), totalRight, 1);

  const lx = 80, rx = W - 80, nodeW = 18, gap = 8;

  let lY = 40;
  const lNodes = leftNodes.map(n => {
    const h = Math.max(16, (n.value / maxVal) * (H - 80));
    const node = { ...n, x: lx, y: lY, h };
    lY += h + gap;
    return node;
  });

  let rY = 40;
  const rNodes = rightNodes.map(n => {
    const h = Math.max(16, (n.value / maxVal) * (H - 80));
    const node = { ...n, x: rx - nodeW, y: rY, h };
    rY += h + gap;
    return node;
  });

  const flows = [];
  lNodes.forEach(ln => {
    let lOffset = 0;
    rNodes.forEach(rn => {
      const flowVal = ln.value * (rn.value / Math.max(totalRight, 1));
      const flowH = Math.max(1, (flowVal / maxVal) * (H - 80));
      const ry0 = rn.y + ((flows.filter(f => f.rId === rn.id).reduce((s, f) => s + f.fH, 0)) / Math.max(rn.h, 1)) * rn.h;
      const ry1 = ry0 + flowH;
      flows.push({ lId: ln.id, rId: rn.id, fH: flowH, lColor: ln.color, rColor: rn.color, ly0: ln.y + lOffset, ly1: ln.y + lOffset + flowH, ry0, ry1 });
      lOffset += flowH;
    });
  });

  return (
    <div style={{ background: C.panel, borderRadius: 10, padding: "16px 14px" }}>
      <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 12 }}>CAPITAL FLOW SANKEY — HOW YOUR BUDGET MOVED</div>
      <svg width={W} height={H} style={{ display: "block", maxWidth: "100%" }}>
        <defs>
          {flows.map((f, i) => (
            <linearGradient key={i} id={`sg-flow-${i}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%"   stopColor={f.lColor} stopOpacity="0.5" />
              <stop offset="100%" stopColor={f.rColor} stopOpacity="0.5" />
            </linearGradient>
          ))}
        </defs>
        {flows.map((f, i) => {
          const mx = (lx + nodeW + rx - nodeW) / 2;
          const d = `M ${lx + nodeW} ${f.ly0} C ${mx} ${f.ly0}, ${mx} ${f.ry0}, ${rx - nodeW} ${f.ry0} L ${rx - nodeW} ${f.ry1} C ${mx} ${f.ry1}, ${mx} ${f.ly1}, ${lx + nodeW} ${f.ly1} Z`;
          return <path key={i} d={d} fill={`url(#sg-flow-${i})`} opacity={0.7} />;
        })}
        {lNodes.map(n => (
          <g key={n.id}>
            <rect x={n.x} y={n.y} width={nodeW} height={Math.max(n.h, 4)} fill={n.color} rx={3} />
            {n.label.split("\n").map((line, i) => (
              <text key={i} x={n.x - 6} y={n.y + n.h / 2 + (i - 0.5) * 12} textAnchor="end" fill={n.color} fontSize={10} fontFamily={F.mono} fontWeight={600}>{line}</text>
            ))}
          </g>
        ))}
        {rNodes.map(n => (
          <g key={n.id}>
            <rect x={n.x} y={n.y} width={nodeW} height={Math.max(n.h, 4)} fill={n.color} rx={3} />
            {n.label.split("\n").map((line, i) => (
              <text key={i} x={n.x + nodeW + 6} y={n.y + Math.max(n.h, 4) / 2 + (i - 0.5) * 12} fill={n.color} fontSize={10} fontFamily={F.mono} fontWeight={600}>{line}</text>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   DECISION DAG
═══════════════════════════════════════════════════ */
function DecisionDAG({ events, timeline }) {
  const W = 680, H = 280;
  const weeksTotal = timeline.cashHistory.length - 1;
  const nodeR = 10;
  const margin = { l: 30, r: 30, t: 36, b: 28 };
  const iW = W - margin.l - margin.r;
  const midY = H / 2;

  const spineNodes = Array.from({ length: weeksTotal + 1 }, (_, i) => ({
    id: `w${i}`, week: i,
    x: margin.l + (i / Math.max(weeksTotal, 1)) * iW,
    y: midY,
    cash: timeline.cashHistory[i],
    z: timeline.zHistory[i],
    event: events.find(e => e.week === i) || null,
  }));

  const branches = [];
  events.forEach(ev => {
    const spine = spineNodes.find(n => n.week === ev.week);
    if (!spine) return;
    ev.options.filter(o => o.id !== ev.choice?.id).forEach((opt, idx) => {
      const angle = idx === 0 ? -Math.PI / 4 : Math.PI / 4;
      const bx = spine.x + 55 * Math.cos(angle);
      const by = spine.y + 55 * Math.sin(angle);
      branches.push({ id: `${ev.id}-${opt.id}`, parentX: spine.x, parentY: spine.y, x: bx, y: by, opt, taken: false });
    });
  });

  const zColor = z => z > 2.9 ? C.green : z > 1.23 ? C.amber : C.red;

  return (
    <div style={{ background: C.panel, borderRadius: 10, padding: "16px 14px" }}>
      <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 12 }}>DECISION DAG — TIMELINE + COUNTERFACTUAL BRANCHES</div>
      <svg width={W} height={H} style={{ display: "block", maxWidth: "100%" }}>
        <rect x={margin.l} y={midY + 28} width={iW} height={H - midY - 28 - margin.b} fill={C.red} opacity={0.06} rx={4} />
        <text x={margin.l + 4} y={H - margin.b - 3} fill={C.red} fontSize={8} fontFamily={F.mono} opacity={0.55}>BANKRUPT ZONE (Z &lt; 1.23)</text>
        <line x1={margin.l} y1={midY} x2={margin.l + iW} y2={midY} stroke={C.borderHi} strokeWidth={1.5} strokeDasharray="4,3" />
        {spineNodes.filter((_, i) => i % 2 === 0).map(n => (
          <text key={n.id} x={n.x} y={midY + 26} textAnchor="middle" fill={C.textDim} fontSize={8} fontFamily={F.mono}>W{n.week}</text>
        ))}
        {branches.map(b => (
          <g key={b.id}>
            <line x1={b.parentX} y1={b.parentY} x2={b.x} y2={b.y} stroke={C.red} strokeWidth={1} strokeDasharray="3,3" opacity={0.4} />
            <circle cx={b.x} cy={b.y} r={6} fill={C.red} fillOpacity={0.12} stroke={C.red} strokeWidth={1} opacity={0.55} />
          </g>
        ))}
        {spineNodes.map((n, i) => {
          const hasEvent = !!n.event;
          const cashDelta = i > 0 ? (n.cash - timeline.cashHistory[i - 1]) : 0;
          return (
            <g key={n.id}>
              {i > 0 && <line x1={n.x} y1={midY - 5} x2={n.x} y2={midY + 5} stroke={cashDelta >= 0 ? C.green : C.red} strokeWidth={1.5} opacity={0.7} />}
              <circle cx={n.x} cy={n.y} r={hasEvent ? nodeR + 2 : nodeR} fill={hasEvent ? C.amber : zColor(n.z ?? 2)} opacity={0.92} />
              {hasEvent && <text x={n.x} y={n.y + 1} textAnchor="middle" dominantBaseline="middle" fontSize={10}>{n.event.icon}</text>}
              {!hasEvent && <text x={n.x} y={n.y + 1} textAnchor="middle" dominantBaseline="middle" fill={C.bg} fontSize={7} fontFamily={F.mono} fontWeight={700}>{n.week}</text>}
              {(hasEvent || i === 0 || i === weeksTotal || i % 4 === 0) && (
                <text x={n.x} y={n.y - 18} textAnchor="middle" fill={zColor(n.z ?? 2)} fontSize={8} fontFamily={F.mono}>{fmt$(n.cash ?? 0)}</text>
              )}
              {hasEvent && (
                <text x={n.x} y={n.y - 32} textAnchor="middle" fill={C.amber} fontSize={8} fontFamily={F.mono}>{n.event.choice?.label}</text>
              )}
            </g>
          );
        })}
        <g transform={`translate(${margin.l},12)`}>
          {[{ c: C.amber, l: "Event node" }, { c: C.green, l: "Z-safe" }, { c: C.red, l: "Unchosen path" }].map(({ c, l }, i) => (
            <g key={l} transform={`translate(${i * 130},0)`}>
              <circle cx={6} cy={6} r={5} fill={c} opacity={0.9} />
              <text x={15} y={10} fill={C.textDim} fontSize={8} fontFamily={F.mono}>{l}</text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MAIN REPORT
═══════════════════════════════════════════════════ */
const GRADE_COLORS = { "A+": "#14B8A6", A: "#22C55E", B: "#F59E0B", C: "#F97316", D: "#EF4444" };

function Sparkline({ data, color, w = 300, h = 60 }) {
  const min = Math.min(...data), max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => `${(i / Math.max(data.length - 1, 1)) * w},${h - ((v - min) / range) * h}`).join(" ");
  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

/**
 * EndGameReport — full post-game analytics modal.
 *
 * Props:
 *   timeline  — from buildTimeline() in analyticsEngine.js
 *   events    — array of crisis/event objects {id, week, icon, title, type, color, options, choice}
 *   budget    — number (starting budget)
 *   level     — { name, id }
 *   onClose   — () => void
 */
export default function EndGameReport({ timeline, events, budget, level, onClose }) {
  const [activeSection, setActiveSection] = useState("overview");
  const { finalCash, finalZ, totalCostByCategory, cashHistory, zHistory, costBreakdown } = timeline;

  const totalSpend = (totalCostByCategory.opex ?? 0)
    + (totalCostByCategory.holding ?? 0)
    + (totalCostByCategory.orderCost ?? 0)
    + (totalCostByCategory.crisisCost ?? 0);
  const netProfit = (totalCostByCategory.revenue ?? 0) - totalSpend;
  const roi = ((finalCash - budget) / Math.max(budget, 1) * 100).toFixed(1);
  const weeks = cashHistory.length - 1;

  const grade = parseFloat(roi) > 20 && finalZ > 2.5 ? "A+"
    : parseFloat(roi) > 10 && finalZ > 1.8 ? "A"
    : parseFloat(roi) > 0  && finalZ > 1.4 ? "B"
    : parseFloat(roi) > -20 ? "C" : "D";
  const gradeColor = GRADE_COLORS[grade] ?? C.textDim;

  const sections = [
    ["overview", "📊 Overview"],
    ["perWeek",  "📅 Per-Week"],
    ["sankey",   "🌊 Capital Flow"],
    ["dag",      "🔀 Decision DAG"],
    ["events",   "⚡ Events"],
  ];

  const cfoCopy = {
    "A+": `Exceptional. You grew capital by ${roi}% while maintaining a healthy Z-Score of ${finalZ.toFixed(2)}. Crisis response was decisive and the strategy showed intelligent adaptation.`,
    "A":  `Strong performance. ${roi}% ROI with Z-Score ${finalZ.toFixed(2)} reflects solid operational discipline. Most crisis decisions were optimal.`,
    "B":  `Adequate, but leaving value on the table. Z-Score drift to ${finalZ.toFixed(2)} suggests reactive risk management. Crisis costs of ${fmt$(totalCostByCategory.crisisCost)} could be reduced with earlier strategy switching.`,
    "C":  `Capital erosion detected. ${fmt$(totalCostByCategory.crisisCost)} in crisis costs combined with ${fmt$(totalCostByCategory.holding ?? 0)} in holding costs signals poor strategy-event alignment. Review the Sankey to identify largest value bleeds.`,
    "D":  `Critical underperformance. Holding costs, crisis response delays, and Z-Score deterioration compounded. Full strategy review recommended before next cycle.`,
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 600, background: "rgba(2,4,8,0.97)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <style>{`
        @keyframes egr-fadeIn { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:none; } }
        @keyframes egr-pulseGlow { 0%,100%{ box-shadow:0 0 0 0 transparent } 50%{ box-shadow:0 0 24px ${C.teal}44 } }
      `}</style>
      <div style={{ background: C.bg, border: `1px solid ${C.borderHi}`, borderRadius: 18, width: "100%", maxWidth: 920, maxHeight: "94vh", display: "flex", flexDirection: "column", animation: "egr-fadeIn 0.5s ease" }}>

        {/* ── Header ── */}
        <div style={{ padding: "20px 24px", borderBottom: `1px solid ${C.border}`, background: `linear-gradient(135deg, ${C.panel} 0%, ${C.bg} 100%)`, flexShrink: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontFamily: F.display, fontSize: 26, fontWeight: 700, color: C.textBright, letterSpacing: 3 }}>POST-GAME INTELLIGENCE REPORT</div>
              <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginTop: 2 }}>STORMCROW BREWERY · {level?.name?.toUpperCase()} · {weeks}-WEEK SIMULATION</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontFamily: F.display, fontSize: 54, color: gradeColor, lineHeight: 1, animation: "egr-pulseGlow 2s infinite" }}>{grade}</div>
              <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 1 }}>FINAL GRADE</div>
            </div>
            <button onClick={onClose} style={{ background: C.panel, border: `1px solid ${C.border}`, color: C.textDim, padding: "8px 18px", borderRadius: 8, fontFamily: F.mono, fontSize: 11, cursor: "pointer" }}>✕ CLOSE</button>
          </div>

          {/* KPI strip */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 10, marginTop: 18 }}>
            {[
              { l: "Final Cash",      v: fmt$(finalCash),                       s: `${parseFloat(roi) >= 0 ? "+" : ""}${roi}% ROI`,          c: finalCash > budget ? C.green  : C.red    },
              { l: "Starting Budget", v: fmt$(budget),                           s: "initial capital",                                          c: C.blue                                   },
              { l: "Final Z-Score",   v: finalZ.toFixed(2),                      s: finalZ > 2.9 ? "SAFE" : finalZ > 1.23 ? "GREY ZONE" : "BANKRUPT", c: finalZ > 2.9 ? C.green : finalZ > 1.23 ? C.amber : C.red },
              { l: "Total Revenue",   v: fmt$(totalCostByCategory.revenue ?? 0), s: `over ${weeks} weeks`,                                     c: C.teal                                   },
              { l: "Crisis Costs",    v: fmt$(totalCostByCategory.crisisCost ?? 0), s: `${events.length} events`,                              c: C.purple                                 },
            ].map(x => (
              <div key={x.l} style={{ background: C.panel, borderRadius: 8, padding: "10px 12px" }}>
                <div style={{ fontSize: 8, fontFamily: F.mono, color: C.textDim, letterSpacing: 1.5, marginBottom: 4 }}>{x.l}</div>
                <div style={{ fontFamily: F.display, fontSize: 22, color: x.c, fontWeight: 700 }}>{x.v}</div>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, marginTop: 2 }}>{x.s}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Tab bar ── */}
        <div style={{ display: "flex", borderBottom: `1px solid ${C.border}`, flexShrink: 0, background: C.surface, overflowX: "auto" }}>
          {sections.map(([id, label]) => (
            <button key={id} onClick={() => setActiveSection(id)}
              style={{ padding: "10px 16px", background: "none", border: "none", borderBottom: `2px solid ${activeSection === id ? C.blue : "transparent"}`, color: activeSection === id ? C.blue : C.textDim, fontFamily: F.mono, fontSize: 10, cursor: "pointer", letterSpacing: 0.5, transition: "all 0.15s", whiteSpace: "nowrap", flexShrink: 0 }}>
              {label}
            </button>
          ))}
        </div>

        {/* ── Content ── */}
        <div style={{ flex: 1, overflowY: "auto", padding: "18px 22px" }}>

          {/* OVERVIEW */}
          {activeSection === "overview" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16, animation: "egr-fadeIn 0.3s ease" }}>
              {/* Cost breakdown bars */}
              <div style={{ background: C.panel, borderRadius: 10, padding: "14px 16px" }}>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 12 }}>COST BREAKDOWN vs REVENUE</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                  {[
                    { l: "Revenue",      v: totalCostByCategory.revenue   ?? 0, c: C.green  },
                    { l: "Operations",   v: totalCostByCategory.opex      ?? 0, c: C.red    },
                    { l: "Order Costs",  v: totalCostByCategory.orderCost ?? 0, c: C.orange },
                    { l: "Holding",      v: totalCostByCategory.holding   ?? 0, c: C.amber  },
                    { l: "Crisis Costs", v: totalCostByCategory.crisisCost?? 0, c: C.purple },
                  ].map(x => {
                    const maxV = Math.max(totalCostByCategory.revenue ?? 0, 1);
                    const pct = Math.min(x.v / maxV, 1);
                    return (
                      <div key={x.l} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ width: 90, fontSize: 10, fontFamily: F.mono, color: C.textDim, flexShrink: 0 }}>{x.l}</div>
                        <div style={{ flex: 1, height: 16, background: C.panel2, borderRadius: 3, overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${pct * 100}%`, background: x.c, borderRadius: 3, opacity: 0.85, transition: "width 0.6s ease" }} />
                        </div>
                        <div style={{ width: 70, textAlign: "right", fontSize: 11, fontFamily: F.mono, color: x.c, fontWeight: 700 }}>{fmt$(x.v)}</div>
                        <div style={{ width: 40, textAlign: "right", fontSize: 10, fontFamily: F.mono, color: C.textDim }}>{(pct * 100).toFixed(0)}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sparklines */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div style={{ background: C.panel, borderRadius: 10, padding: "12px 14px" }}>
                  <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 1.5, marginBottom: 8 }}>CASH TRAJECTORY</div>
                  <Sparkline data={cashHistory} color={finalCash > budget ? C.teal : C.red} w={290} h={60} />
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
                    <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim }}>W0: {fmt$(budget)}</span>
                    <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim }}>W{weeks}: {fmt$(finalCash)}</span>
                  </div>
                </div>
                <div style={{ background: C.panel, borderRadius: 10, padding: "12px 14px" }}>
                  <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 1.5, marginBottom: 8 }}>Z-SCORE TRAJECTORY</div>
                  <Sparkline data={zHistory} color={finalZ > 2.9 ? C.green : finalZ > 1.23 ? C.amber : C.red} w={290} h={60} />
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
                    <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim }}>Start: {(zHistory[0] ?? 2.4).toFixed(2)}</span>
                    <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim }}>End: {finalZ.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* CFO Assessment */}
              <div style={{ background: `${gradeColor}0C`, border: `1px solid ${gradeColor}33`, borderRadius: 10, padding: "14px 16px" }}>
                <div style={{ fontSize: 10, fontFamily: F.mono, color: gradeColor, letterSpacing: 1.5, marginBottom: 8 }}>▸ CFO PERFORMANCE ASSESSMENT</div>
                <div style={{ fontSize: 13, fontFamily: F.ui, color: C.text, lineHeight: 1.8 }}>{cfoCopy[grade]}</div>
              </div>
            </div>
          )}

          {/* PER-WEEK */}
          {activeSection === "perWeek" && (
            <div style={{ animation: "egr-fadeIn 0.3s ease" }}>
              <div style={{ background: C.panel, borderRadius: 10, overflow: "hidden" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: F.mono, fontSize: 10 }}>
                  <thead>
                    <tr style={{ background: C.panel2 }}>
                      {["Week", "Cash", "Δ Cash", "Z-Score", "Revenue", "Opex", "Orders", "Crisis", "Event"].map(h => (
                        <th key={h} style={{ padding: "9px 10px", textAlign: h === "Week" || h === "Event" ? "left" : "right", color: C.textDim, fontWeight: 600, fontSize: 9, letterSpacing: 1, borderBottom: `1px solid ${C.border}` }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {costBreakdown.map((row, i) => {
                      const prevCash = i === 0 ? budget : (costBreakdown[i - 1]?.netCash ?? budget);
                      const delta = (row.netCash ?? 0) - prevCash;
                      const ev = row.event;
                      return (
                        <tr key={row.week} style={{ borderTop: `1px solid ${C.border}`, background: ev ? `${ev.color}08` : "transparent" }}>
                          <td style={{ padding: "7px 10px", color: C.textDim }}>W{row.week}</td>
                          <td style={{ padding: "7px 10px", textAlign: "right", color: (row.netCash ?? 0) < budget * 0.4 ? C.red : C.text }}>{fmt$(row.netCash ?? 0)}</td>
                          <td style={{ padding: "7px 10px", textAlign: "right", color: delta >= 0 ? C.green : C.red, fontWeight: 600 }}>{delta >= 0 ? "+" : ""}{fmt$(delta)}</td>
                          <td style={{ padding: "7px 10px", textAlign: "right", color: (row.z ?? 2) > 2.9 ? C.green : (row.z ?? 2) > 1.23 ? C.amber : C.red }}>{(row.z ?? 0).toFixed(2)}</td>
                          <td style={{ padding: "7px 10px", textAlign: "right", color: C.green }}>{fmt$(row.revenue ?? 0)}</td>
                          <td style={{ padding: "7px 10px", textAlign: "right", color: C.textDim }}>{fmt$(row.opex ?? 0)}</td>
                          <td style={{ padding: "7px 10px", textAlign: "right", color: C.textDim }}>{fmt$(row.orderCost ?? 0)}</td>
                          <td style={{ padding: "7px 10px", textAlign: "right", color: (row.crisis ?? 0) > 0 ? C.purple : C.textDim, fontWeight: (row.crisis ?? 0) > 0 ? 700 : 400 }}>{(row.crisis ?? 0) > 0 ? fmt$(row.crisis) : "—"}</td>
                          <td style={{ padding: "7px 10px" }}>
                            {ev ? <span style={{ fontSize: 10, color: ev.color }}>{ev.icon} {ev.choice?.label}</span> : <span style={{ color: C.textDim }}>—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: C.panel2, borderTop: `2px solid ${C.border}` }}>
                      <td style={{ padding: "8px 10px", color: C.textBright, fontWeight: 700 }}>TOTAL</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", color: finalCash > budget ? C.green : C.red, fontWeight: 700 }}>{fmt$(finalCash)}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", color: finalCash > budget ? C.green : C.red, fontWeight: 700 }}>{finalCash > budget ? "+" : ""}{fmt$(finalCash - budget)}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", color: C.textDim }}>{finalZ.toFixed(2)}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", color: C.green, fontWeight: 700 }}>{fmt$(totalCostByCategory.revenue ?? 0)}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", color: C.textDim, fontWeight: 700 }}>{fmt$(totalCostByCategory.opex ?? 0)}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", color: C.textDim, fontWeight: 700 }}>{fmt$(totalCostByCategory.orderCost ?? 0)}</td>
                      <td style={{ padding: "8px 10px", textAlign: "right", color: C.purple, fontWeight: 700 }}>{fmt$(totalCostByCategory.crisisCost ?? 0)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* SANKEY */}
          {activeSection === "sankey" && (
            <div style={{ animation: "egr-fadeIn 0.3s ease", display: "flex", flexDirection: "column", gap: 14 }}>
              <SankeyDiagram timeline={timeline} budget={budget} />
              <div style={{ background: C.panel, borderRadius: 10, padding: "12px 14px" }}>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 1.5, marginBottom: 10 }}>CAPITAL ALLOCATION BREAKDOWN</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                  {[
                    { l: "Revenue Generated", v: totalCostByCategory.revenue ?? 0, c: C.green,  isStr: false },
                    { l: "Total Spend",        v: totalSpend,                         c: C.red,    isStr: false },
                    { l: "Net Profit",         v: netProfit,                          c: netProfit > 0 ? C.teal : C.red, isStr: false },
                    { l: "ROI",                v: `${parseFloat(roi) >= 0 ? "+" : ""}${roi}%`,   c: parseFloat(roi) > 0 ? C.green : C.red, isStr: true },
                  ].map(x => (
                    <div key={x.l} style={{ background: C.panel2, borderRadius: 7, padding: "10px 12px", textAlign: "center" }}>
                      <div style={{ fontFamily: F.display, fontSize: 22, color: x.c, fontWeight: 700 }}>{x.isStr ? x.v : fmt$(x.v)}</div>
                      <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, marginTop: 3 }}>{x.l}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* DAG */}
          {activeSection === "dag" && (
            <div style={{ animation: "egr-fadeIn 0.3s ease", display: "flex", flexDirection: "column", gap: 14 }}>
              <DecisionDAG events={events} timeline={timeline} />
              <div style={{ background: C.panel, borderRadius: 10, padding: "14px 16px" }}>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 1.5, marginBottom: 10 }}>COUNTERFACTUAL ANALYSIS — WHAT IF YOU CHOSE DIFFERENTLY?</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {events.map(ev => {
                    const altOptions = ev.options.filter(o => o.id !== ev.choice?.id);
                    if (!altOptions.length) return null;
                    const bestAlt = altOptions.reduce((best, o) => (o.zDelta ?? 0) > (best.zDelta ?? 0) ? o : best, altOptions[0]);
                    const worstAlt = altOptions.reduce((worst, o) => (o.zDelta ?? 0) < (worst.zDelta ?? 0) ? o : worst, altOptions[0]);
                    const chosenWasBest = (ev.choice?.zDelta ?? 0) >= Math.max(...ev.options.map(o => o.zDelta ?? 0));
                    return (
                      <div key={ev.id} style={{ background: C.panel2, border: `1px solid ${chosenWasBest ? C.green : C.amber}33`, borderRadius: 8, padding: "10px 13px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                          <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
                            <span style={{ fontSize: 16 }}>{ev.icon}</span>
                            <div style={{ fontFamily: F.mono, fontSize: 11, fontWeight: 700, color: C.textBright }}>W{ev.week}: {ev.title}</div>
                          </div>
                          <span style={{ fontSize: 9, fontFamily: F.mono, color: chosenWasBest ? C.green : C.amber, background: `${chosenWasBest ? C.green : C.amber}15`, padding: "2px 7px", borderRadius: 3 }}>
                            {chosenWasBest ? "✓ OPTIMAL" : "⚠ SUBOPTIMAL"}
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: 12, fontSize: 10, fontFamily: F.mono, flexWrap: "wrap" }}>
                          <div><span style={{ color: C.textDim }}>Chosen: </span><span style={{ color: C.blue }}>{ev.choice?.icon} {ev.choice?.label}</span><span style={{ color: C.textDim }}> (ζ {(ev.choice?.zDelta ?? 0) >= 0 ? "+" : ""}{(ev.choice?.zDelta ?? 0).toFixed(2)})</span></div>
                          <div><span style={{ color: C.textDim }}>Best alt: </span><span style={{ color: C.green }}>{bestAlt?.icon} {bestAlt?.label}</span><span style={{ color: C.textDim }}> (ζ {(bestAlt?.zDelta ?? 0) >= 0 ? "+" : ""}{(bestAlt?.zDelta ?? 0).toFixed(2)})</span></div>
                          <div><span style={{ color: C.textDim }}>Worst: </span><span style={{ color: C.red }}>{worstAlt?.icon} {worstAlt?.label}</span><span style={{ color: C.textDim }}> (ζ {(worstAlt?.zDelta ?? 0) >= 0 ? "+" : ""}{(worstAlt?.zDelta ?? 0).toFixed(2)})</span></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* EVENTS */}
          {activeSection === "events" && (
            <div style={{ animation: "egr-fadeIn 0.3s ease", display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 4 }}>EVENT-BY-EVENT DECISION AUDIT</div>
              {events.map(ev => {
                const cashBefore = timeline.cashHistory[(ev.week ?? 1) - 1] ?? budget;
                const cashAfter  = timeline.cashHistory[ev.week ?? 1]     ?? cashBefore;
                const cashImpact = cashAfter - cashBefore;
                return (
                  <div key={ev.id} style={{ background: C.panel, border: `1px solid ${ev.color}44`, borderRadius: 12, overflow: "hidden" }}>
                    <div style={{ background: `linear-gradient(135deg, ${ev.color}18, transparent)`, borderBottom: `1px solid ${ev.color}33`, padding: "11px 15px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        <span style={{ fontSize: 22 }}>{ev.icon}</span>
                        <div>
                          <div style={{ fontFamily: F.mono, fontSize: 13, fontWeight: 700, color: C.textBright }}>{ev.title}</div>
                          <div style={{ fontSize: 9, fontFamily: F.mono, color: ev.color, letterSpacing: 1 }}>WEEK {ev.week} · {ev.type?.toUpperCase()}</div>
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 11, fontFamily: F.mono, color: cashImpact >= 0 ? C.green : C.red, fontWeight: 700 }}>{cashImpact >= 0 ? "+" : ""}{fmt$(cashImpact)}</div>
                        <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim }}>net cash impact</div>
                      </div>
                    </div>
                    <div style={{ padding: "12px 15px" }}>
                      <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(ev.options?.length ?? 1, 4)}, 1fr)`, gap: 8 }}>
                        {(ev.options ?? []).map(opt => {
                          const isChosen = opt.id === ev.choice?.id;
                          return (
                            <div key={opt.id} style={{ background: isChosen ? `${ev.color}14` : C.panel2, border: `1.5px solid ${isChosen ? ev.color : C.border}`, borderRadius: 8, padding: "10px 12px" }}>
                              {isChosen && <div style={{ fontSize: 8, fontFamily: F.mono, color: ev.color, letterSpacing: 1, marginBottom: 5 }}>✓ CHOSEN</div>}
                              <div style={{ fontSize: 17, marginBottom: 4 }}>{opt.icon}</div>
                              <div style={{ fontSize: 11, fontFamily: F.mono, fontWeight: 700, color: isChosen ? ev.color : C.text, marginBottom: 6 }}>{opt.label}</div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                <div style={{ display: "flex", justifyContent: "space-between" }}>
                                  <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim }}>Cost</span>
                                  <span style={{ fontSize: 10, fontFamily: F.mono, color: (opt.cost ?? 0) > 0 ? C.red : (opt.cost ?? 0) < 0 ? C.green : C.textDim, fontWeight: 600 }}>
                                    {(opt.cost ?? 0) === 0 ? "Free" : `${(opt.cost ?? 0) > 0 ? "−" : "+"}${fmt$(Math.abs(opt.cost ?? 0))}`}
                                  </span>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between" }}>
                                  <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim }}>Z impact</span>
                                  <span style={{ fontSize: 10, fontFamily: F.mono, color: (opt.zDelta ?? 0) >= 0 ? C.green : C.red, fontWeight: 600 }}>{(opt.zDelta ?? 0) >= 0 ? "+" : ""}{(opt.zDelta ?? 0).toFixed(2)}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
