import React from "react";
import { C, F, cl } from "../constants/tokens";

export default function EndScreen({ z, budget, decisions, level, onRestart, onNextLevel, onMenu }) {
  const win = z >= 1.23 && budget > 0;
  const rapiRaw = budget > 0 ? (budget / level.budget) * Math.log(Math.max(0.01, z)) : 0;
  const grade = rapiRaw > 0.6 ? "A" : rapiRaw > 0.35 ? "B" : rapiRaw > 0.15 ? "C" : "D";
  const gc = rapiRaw > 0.6 ? C.green : rapiRaw > 0.35 ? C.amber : rapiRaw > 0.15 ? C.orange : C.red;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 900, background: "rgba(0,0,0,0.92)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: C.panel, border: `2px solid ${win ? C.green : C.red}`, borderRadius: 18, padding: "36px 42px", maxWidth: 520, width: "92%", textAlign: "center", boxShadow: "0 32px 100px rgba(0,0,0,0.6)", animation: "popIn 0.4s cubic-bezier(.34,1.56,.64,1)" }}>
        <div style={{ fontSize: 56, marginBottom: 10 }}>{win ? "🏆" : "💸"}</div>
        <h1 style={{ fontFamily: F.display, fontSize: 24, color: win ? C.green : C.red, margin: "0 0 8px" }}>{win ? `Level ${level.id} Complete!` : "Brewery Bankrupt"}</h1>
        <div style={{ fontFamily: F.mono, fontSize: 10, color: level.color, letterSpacing: 2, marginBottom: 12 }}>{level.name.toUpperCase()}</div>
        <p style={{ fontFamily: F.ui, fontSize: 13, color: C.textDim, lineHeight: 1.75, margin: "0 0 24px" }}>
          {win ? `${level.weeks} weeks, ${decisions} crises resolved on ${level.name}.` : "Z-Score fell below 1.23. The bank called in the loans."}
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 24 }}>
          {[
            { l: "Final ζ", v: `${z.toFixed(2)}`, c: z >= 2.9 ? C.green : z >= 1.23 ? C.amber : C.red },
            { l: "Cash Left", v: `$${Math.round(budget / 1000)}k`, c: budget > level.budget * 0.5 ? C.green : C.amber },
            { l: "Grade", v: grade, c: gc }
          ].map(x => (
            <div key={x.l} style={{ background: C.panel2, borderRadius: 9, padding: "12px 8px" }}>
              <div style={{ fontFamily: F.display, fontSize: 26, color: x.c, fontWeight: 700 }}>{x.v}</div>
              <div style={{ fontFamily: F.mono, fontSize: 9, color: C.textDim, marginTop: 3 }}>{x.l}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button onClick={onRestart} style={{ background: C.panel2, color: C.text, border: `1px solid ${C.borderHi}`, padding: "9px 20px", borderRadius: 8, fontFamily: F.ui, fontSize: 13, cursor: "pointer", fontWeight: 700 }}>↺ Retry</button>
          {win && level.id < 4 && <button onClick={() => onNextLevel(level.id + 1)} style={{ background: C.green, color: "#fff", border: "none", padding: "9px 20px", borderRadius: 8, fontFamily: F.ui, fontSize: 13, cursor: "pointer", fontWeight: 700 }}>Next Level →</button>}
          <button onClick={onMenu} style={{ background: "transparent", color: C.textDim, border: `1px solid ${C.border}`, padding: "9px 14px", borderRadius: 8, fontFamily: F.ui, fontSize: 12, cursor: "pointer" }}>Level Select</button>
        </div>
      </div>
    </div>
  );
}
