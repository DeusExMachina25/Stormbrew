import { useMemo } from "react";
import { C, F, cl } from "../constants/tokens";
import { evaluate } from "../engine/brewerySupplyChain";

/**
 * Thin adapter: maps the legacy runMonteCarlo(budget, z, cost, zDelta, weeks, runs)
 * call to the new evaluate() API from brewerySupplyChain.js.
 */
function runMonteCarlo(budget, z, cost, zDelta, weeks, runs) {
  const initialZ     = cl(z + (zDelta || 0), 0.5, 4.0);
  // Derive rough order quantities from the per-week cost envelope
  const orderKegs    = Math.max(1, Math.round((budget * 0.008)));
  const orderBottles = Math.max(1, Math.round((budget * 0.04)));
  return evaluate(orderKegs, orderBottles, { initialZ, weeks, runs });
}

export default function MCPreview({ budget, z, option, onClose }) {
  const result = useMemo(
    () => runMonteCarlo(budget, z, option.cost || 0, option.zDelta || 0, 12, 80),
    [option.id]  // eslint-disable-line react-hooks/exhaustive-deps
  );

  const W = 310, H = 130, p = { t: 10, r: 10, b: 24, l: 44 };
  const iW = W - p.l - p.r, iH = H - p.t - p.b;
  const data = result.bandData;
  const allVals = data.flatMap(d => [d.p5, d.p95]);
  const minY = Math.min(...allVals, 0), maxY = Math.max(...allVals, budget * 1.1);
  const scX = i => (i / (data.length - 1)) * iW;
  const scY = v => iH - cl((v - minY) / (maxY - minY), 0, 1) * iH;
  const poly = (lo, hi) => [
    ...data.map((d, i) => `${scX(i)},${scY(d[hi])}`),
    ...data.slice().reverse().map((d, i) => `${scX(data.length - 1 - i)},${scY(d[lo])}`),
  ].join(" ");
  const line = k => data.map((d, i) => `${i === 0 ? "M" : "L"}${scX(i)},${scY(d[k])}`).join(" ");
  const bc = result.pBankrupt > 0.4 ? C.red : result.pBankrupt > 0.2 ? C.amber : C.green;

  return (
    <div style={{ background: C.panel2, border: `1px solid ${C.borderHi}`, borderRadius: 10, padding: 12, marginTop: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 700, color: C.textBright }}>📊 Monte Carlo — 80 Runs</div>
        <button onClick={onClose} style={{ background: "none", border: "none", color: C.textDim, cursor: "pointer", fontSize: 12 }}>✕</button>
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 8 }}>
        {[
          { l: "Bankrupt Risk", v: `${(result.pBankrupt * 100).toFixed(0)}%`, c: bc },
          { l: "VaR 5th%", v: `$${Math.round(result.var95 / 1000)}k`, c: C.amber },
          { l: "Median", v: `$${Math.round(result.median / 1000)}k`, c: C.green },
        ].map(x => (
          <div key={x.l} style={{ flex: 1, background: C.panel, borderRadius: 6, padding: "6px", textAlign: "center" }}>
            <div style={{ fontFamily: F.mono, fontSize: 15, color: x.c, fontWeight: 700 }}>{x.v}</div>
            <div style={{ fontSize: 8, color: C.textDim, marginTop: 1 }}>{x.l}</div>
          </div>
        ))}
      </div>
      <svg width={W} height={H}>
        <g transform={`translate(${p.l},${p.t})`}>
          {[0, budget * 0.5, budget].map((v, i) => (
            <g key={i}>
              <line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.7} />
              <text x={-3} y={scY(v) + 4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>${Math.round(v / 1000)}k</text>
            </g>
          ))}
          <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.7} />
          <polygon points={poly("p5", "p95")} fill={C.blue} fillOpacity={0.07} />
          <polygon points={poly("p25", "p75")} fill={C.blue} fillOpacity={0.14} />
          <path d={line("p50")} fill="none" stroke={C.blue} strokeWidth={2} />
        </g>
      </svg>
    </div>
  );
}
