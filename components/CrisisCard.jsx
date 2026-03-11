import React, { useState, useMemo } from "react";
import { C, F, cl } from "../constants/tokens";

function runMonteCarlo(budget, z, cost, zDelta, weeks = 12, runs = 80) {
  const results = [];
  for (let r = 0; r < runs; r++) {
    let b = budget - cost;
    let zv = cl(z + zDelta, 0.5, 4.0);
    let bankrupt = false;
    const path = [b];
    for (let w = 0; w < weeks; w++) {
      const shock = (Math.random() - 0.48) * 4800 + (Math.random() - 0.5) * 2200;
      const zShock = (Math.random() - 0.52) * 0.12;
      b = cl(b - 2100 + shock, -50000, 999999);
      zv = cl(zv + zShock, 0.4, 4.0);
      path.push(b);
      if (zv < 1.23) { bankrupt = true; break; }
    }
    results.push({ finalCash: b, bankrupt, path });
  }
  const sorted = results.map(r => r.finalCash).sort((a, b) => a - b);
  const pBankrupt = results.filter(r => r.bankrupt).length / runs;
  const p = pct => sorted[Math.floor(pct * runs / 100)] ?? sorted[sorted.length - 1];
  const bandData = Array.from({ length: weeks + 1 }, (_, i) => {
    const vals = results.map(r => r.path[Math.min(i, r.path.length - 1)]).sort((a, b) => a - b);
    return { w: i, p5: vals[Math.floor(0.05 * vals.length)] ?? 0, p25: vals[Math.floor(0.25 * vals.length)] ?? 0, p50: vals[Math.floor(0.50 * vals.length)] ?? 0, p75: vals[Math.floor(0.75 * vals.length)] ?? 0, p95: vals[Math.floor(0.95 * vals.length)] ?? 0 };
  });
  return { pBankrupt, var95: p(5), median: p(50), p75: p(75), bandData };
}

function MCPreview({ budget, z, option, onClose }) {
  const result = useMemo(() => runMonteCarlo(budget, z, option.cost || 0, option.zDelta || 0, 12, 80), [option.id]);
  const W = 310, H = 130, p = { t: 10, r: 10, b: 24, l: 44 };
  const iW = W - p.l - p.r, iH = H - p.t - p.b;
  const data = result.bandData;
  const allVals = data.flatMap(d => [d.p5, d.p95]);
  const minY = Math.min(...allVals, 0), maxY = Math.max(...allVals, budget * 1.1);
  const scX = i => (i / (data.length - 1)) * iW;
  const scY = v => iH - cl((v - minY) / (maxY - minY), 0, 1) * iH;
  const poly = (lo, hi) => [...data.map((d, i) => `${scX(i)},${scY(d[hi])}`), ...data.slice().reverse().map((d, i) => `${scX(data.length - 1 - i)},${scY(d[lo])}`)].join(" ");
  const line = k => data.map((d, i) => `${i === 0 ? "M" : "L"}${scX(i)},${scY(d[k])}`).join(" ");
  const bc = result.pBankrupt > 0.4 ? C.red : result.pBankrupt > 0.2 ? C.amber : C.green;
  return (
    <div style={{ background: C.panel2, border: `1px solid ${C.borderHi}`, borderRadius: 10, padding: 12, marginTop: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, color: C.textBright }}>📊 Monte Carlo — 80 Runs</div>
        <button onClick={onClose} style={{ background: "none", border: "none", color: C.textDim, cursor: "pointer", fontSize: 12 }}>✕</button>
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 8 }}>
        {[{ l: "Bankrupt Risk", v: `${(result.pBankrupt * 100).toFixed(0)}%`, c: bc }, { l: "VaR 5th%", v: `$${Math.round(result.var95 / 1000)}k`, c: C.amber }, { l: "Median", v: `$${Math.round(result.median / 1000)}k`, c: C.green }].map(x => (
          <div key={x.l} style={{ flex: 1, background: C.panel, borderRadius: 6, padding: "6px", textAlign: "center" }}>
            <div style={{ fontFamily: F.mono, fontSize: 15, color: x.c, fontWeight: 700 }}>{x.v}</div>
            <div style={{ fontSize: 8, color: C.textDim, marginTop: 1 }}>{x.l}</div>
          </div>
        ))}
      </div>
      <svg width={W} height={H}>
        <g transform={`translate(${p.l},${p.t})`}>
          {[0, budget * 0.5, budget].map((v, i) => (<g key={i}><line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.7} /><text x={-3} y={scY(v) + 4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>${Math.round(v / 1000)}k</text></g>))}
          <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.7} />
          <polygon points={poly("p5", "p95")} fill={C.blue} fillOpacity={0.07} />
          <polygon points={poly("p25", "p75")} fill={C.blue} fillOpacity={0.14} />
          <path d={line("p50")} fill="none" stroke={C.blue} strokeWidth={2} />
        </g>
      </svg>
    </div>
  );
}

export default function CrisisCard({ crisis, onDecision, budget, z }) {
  const [chosen, setChosen] = useState(null);
  const [mcOpt, setMcOpt] = useState(null);
  const [hov, setHov] = useState(null);
  const col = crisis.color || C.red;

  if (chosen) {
    const opt = crisis.options.find(o => o.id === chosen);
    return (
      <div style={{ background: C.panel2, border: `2px solid ${C.green}`, borderRadius: 12, padding: "14px 16px" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <span style={{ fontSize: 22 }}>✅</span>
          <div>
            <div style={{ fontFamily: F.ui, fontSize: 13, fontWeight: 700, color: C.green, marginBottom: 4 }}>Crisis Resolved</div>
            <div style={{ fontFamily: F.ui, fontSize: 12, color: C.text, lineHeight: 1.55 }}>{opt?.outcome}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <span style={{ fontSize: 11, fontFamily: F.mono, color: opt?.cost > 0 ? C.red : C.green, background: C.panel, padding: "2px 8px", borderRadius: 4 }}>{opt?.cost > 0 ? "−" : "+"} ${Math.abs(opt?.cost || 0).toLocaleString()}</span>
              <span style={{ fontSize: 11, fontFamily: F.mono, color: opt?.zDelta >= 0 ? C.green : C.red, background: C.panel, padding: "2px 8px", borderRadius: 4 }}>ζ {opt?.zDelta >= 0 ? "+" : ""}{opt?.zDelta?.toFixed(1)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: C.panel2, border: `2px solid ${col}`, borderRadius: 12, overflow: "hidden", boxShadow: `0 6px 28px ${col}20`, animation: "crisisIn 0.4s cubic-bezier(.34,1.56,.64,1)" }}>
      <div style={{ background: `linear-gradient(135deg,${col}22,${col}0a)`, borderBottom: `1px solid ${col}44`, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ fontSize: 24 }}>{crisis.icon}</span>
          <div>
            <div style={{ fontFamily: F.ui, fontSize: 14, fontWeight: 700, color: C.textBright }}>{crisis.title}</div>
            <div style={{ fontSize: 9, fontFamily: F.mono, color: col, letterSpacing: 1 }}>{crisis.type?.toUpperCase()} · ⏸ PAUSED</div>
          </div>
        </div>
        <div style={{ fontSize: 10, fontFamily: F.mono, color: col, animation: "blink 1.5s infinite" }}>● AWAITING DECISION</div>
      </div>
      <div style={{ padding: "12px 16px 0" }}>
        <p style={{ fontFamily: F.ui, fontSize: 12, color: C.text, lineHeight: 1.65, margin: 0 }}>{crisis.story}</p>
        <div style={{ marginTop: 9, background: `${col}12`, border: `1px solid ${col}30`, borderRadius: 6, padding: "6px 10px" }}>
          <span style={{ fontSize: 11, fontFamily: F.mono, color: col }}>⚡ {crisis.consequence}</span>
        </div>
      </div>
      <div style={{ padding: "10px 16px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, letterSpacing: 1, marginBottom: 2 }}>RESPONSE OPTIONS:</div>
        {crisis.options.map(opt => (
          <div key={opt.id}>
            <button onClick={() => { setChosen(opt.id); onDecision(opt); }} onMouseEnter={() => setHov(opt.id)} onMouseLeave={() => setHov(null)}
              style={{ background: hov === opt.id ? C.panel2 : C.panel, border: `1.5px solid ${hov === opt.id ? C.borderHi : C.border}`, borderRadius: 8, padding: "9px 12px", cursor: "pointer", textAlign: "left", transition: "all 0.12s", width: "100%", transform: hov === opt.id ? "translateX(2px)" : "none" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={{ display: "flex", gap: 8, flex: 1 }}>
                  <span style={{ fontSize: 18 }}>{opt.icon}</span>
                  <div>
                    <div style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: C.textBright }}>{opt.label}</div>
                    <div style={{ fontFamily: F.ui, fontSize: 11, color: C.textDim, lineHeight: 1.4 }}>{opt.desc}</div>
                  </div>
                </div>
                <div style={{ marginLeft: 10, textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontSize: 12, fontFamily: F.mono, color: opt.cost === 0 ? C.textDim : C.red, fontWeight: 700 }}>{opt.cost === 0 ? "Free" : `−$${opt.cost.toLocaleString()}`}</div>
                  <div style={{ fontSize: 10, fontFamily: F.mono, color: opt.zDelta >= 0 ? C.green : C.red }}>ζ {opt.zDelta >= 0 ? "+" : ""}{opt.zDelta.toFixed(1)}</div>
                </div>
              </div>
            </button>
            <button onClick={() => setMcOpt(mcOpt?.id === opt.id ? null : opt)} style={{ marginTop: 2, background: "transparent", border: "none", color: C.blue, fontFamily: F.mono, fontSize: 10, cursor: "pointer", padding: "0 4px" }}>
              {mcOpt?.id === opt.id ? "▲ hide" : "📊 simulate →"}
            </button>
            {mcOpt?.id === opt.id && <MCPreview budget={budget} z={z} option={opt} onClose={() => setMcOpt(null)} />}
          </div>
        ))}
      </div>
    </div>
  );
}
