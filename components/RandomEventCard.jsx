import React from "react";
import { C, F } from "../constants/tokens";

export default function RandomEventCard({ event, onAccept, onDecline }) {
  return (
    <div style={{ background: C.panel2, border: `2px solid ${event.color}`, borderRadius: 11, padding: "13px 15px", animation: "crisisIn 0.4s cubic-bezier(.34,1.56,.64,1)", marginBottom: 7 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 9 }}>
        <span style={{ fontSize: 22 }}>{event.icon}</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: F.ui, fontSize: 13, fontWeight: 700, color: C.textBright, marginBottom: 2 }}>{event.title}</div>
          <div style={{ fontFamily: F.ui, fontSize: 12, color: C.text, lineHeight: 1.55 }}>{event.desc}</div>
          {event.type === "opportunity" && (
            <div style={{ marginTop: 6, display: "flex", gap: 5, flexWrap: "wrap" }}>
              {event.effect.revenue && <span style={{ fontSize: 10, fontFamily: F.mono, color: C.green, background: C.greenDim, padding: "2px 6px", borderRadius: 3 }}>+${event.effect.revenue.toLocaleString()}/wk</span>}
              {event.effect.cost && <span style={{ fontSize: 10, fontFamily: F.mono, color: C.red, background: C.redDim, padding: "2px 6px", borderRadius: 3 }}>−${event.effect.cost.toLocaleString()}</span>}
              <span style={{ fontSize: 10, fontFamily: F.mono, color: event.effect.zDelta >= 0 ? C.green : C.red, background: C.panel, padding: "2px 6px", borderRadius: 3 }}>ζ {event.effect.zDelta >= 0 ? "+" : ""}{event.effect.zDelta.toFixed(2)}</span>
            </div>
          )}
        </div>
      </div>
      {event.type === "opportunity" ? (
        <div style={{ display: "flex", gap: 7 }}>
          <button onClick={() => onAccept(event)} style={{ flex: 1, background: C.green, color: "#fff", border: "none", padding: "8px", borderRadius: 7, fontFamily: F.ui, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>✓ Accept</button>
          <button onClick={() => onDecline(event)} style={{ flex: 1, background: C.panel, color: C.textDim, border: `1px solid ${C.border}`, padding: "8px", borderRadius: 7, fontFamily: F.ui, fontSize: 12, cursor: "pointer" }}>✕ Decline</button>
        </div>
      ) : (
        <button onClick={() => onDecline(event)} style={{ width: "100%", background: C.panel, color: C.textDim, border: `1px solid ${C.border}`, padding: "7px", borderRadius: 7, fontFamily: F.ui, fontSize: 12, cursor: "pointer" }}>Acknowledge ↵</button>
      )}
    </div>
  );
}
