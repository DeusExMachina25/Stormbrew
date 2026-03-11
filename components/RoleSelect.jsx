import React, { useState } from "react";
import { C, F } from "../constants/tokens";
import { ROLES, RISK_LEVELS } from "../constants/gameData";

export default function RoleSelect({ onSelect }) {
  const [selectedRole, setSelectedRole] = useState(null);
  const [hov, setHov] = useState(null);

  return (
    <div style={{ minHeight: "100vh", background: C.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 24px", fontFamily: F.ui }}>
      <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}} *{box-sizing:border-box;}body{margin:0;}`}</style>

      <div style={{ textAlign: "center", marginBottom: 36, animation: "fadeUp 0.5s ease" }}>
        <div style={{ fontSize: 44, marginBottom: 8 }}>⚗</div>
        <h1 style={{ fontFamily: F.display, fontSize: 30, color: C.textBright, margin: "0 0 6px", fontWeight: 700 }}>Stormcrow Brewery</h1>
        <p style={{ fontFamily: F.mono, fontSize: 11, color: C.textDim, letterSpacing: 2, margin: 0 }}>GLOBAL SUPPLY CHAIN WAR ROOM · MBA EDITION</p>
      </div>

      {!selectedRole ? (
        <>
          <h2 style={{ color: C.textBright, fontFamily: F.display, fontSize: 20, marginBottom: 20, animation: "fadeUp 0.4s ease" }}>Select Your Role</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 14, maxWidth: 800, width: "100%" }}>
            {ROLES.map((role, i) => (
              <button key={role.id} onClick={() => setSelectedRole(role)} onMouseEnter={() => setHov(role.id)} onMouseLeave={() => setHov(null)}
                style={{
                  background: hov === role.id ? C.panel2 : C.panel,
                  border: `1.5px solid ${hov === role.id ? role.color : C.border}`,
                  borderRadius: 13, padding: "18px 20px", cursor: "pointer", textAlign: "left",
                  transition: "all 0.16s", transform: hov === role.id ? "translateY(-2px)" : "none",
                  boxShadow: hov === role.id ? `0 8px 28px ${role.color}28` : "0 2px 8px rgba(0,0,0,0.3)",
                  animation: `fadeUp ${0.3 + i * 0.07}s ease`
                }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9 }}>
                  <span style={{ fontSize: 24 }}>{role.emoji}</span>
                  <div>
                    <div style={{ fontFamily: F.display, fontSize: 16, fontWeight: 700, color: C.textBright }}>{role.name}</div>
                    <div style={{ fontSize: 10, fontFamily: F.mono, color: role.color, letterSpacing: 1 }}>{role.sub.toUpperCase()}</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, background: C.bg, padding: "2px 6px", borderRadius: 3 }}>
                    💰 ${(role.startingBudget / 1000000).toFixed(1)}M Budget
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <h2 style={{ color: C.textBright, fontFamily: F.display, fontSize: 20, marginBottom: 8, animation: "fadeUp 0.4s ease" }}>Select Risk Level</h2>
          <button 
            onClick={() => setSelectedRole(null)}
            style={{ marginBottom: 20, background: "none", border: "none", color: C.textDim, cursor: "pointer", fontFamily: F.ui, textDecoration: "underline", fontSize: 13, animation: "fadeUp 0.4s ease" }}>
            ← Back to Roles
          </button>
          
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 14, maxWidth: 800, width: "100%" }}>
            {RISK_LEVELS.map((risk, i) => (
              <button key={risk.id} onClick={() => onSelect({ role: selectedRole, riskLevel: risk })} onMouseEnter={() => setHov(risk.id)} onMouseLeave={() => setHov(null)}
                style={{
                  background: hov === risk.id ? C.panel2 : C.panel,
                  border: `1.5px solid ${hov === risk.id ? risk.color : C.border}`,
                  borderRadius: 13, padding: "18px 20px", cursor: "pointer", textAlign: "left",
                  transition: "all 0.16s", transform: hov === risk.id ? "translateY(-2px)" : "none",
                  boxShadow: hov === risk.id ? `0 8px 28px ${risk.color}28` : "0 2px 8px rgba(0,0,0,0.3)",
                  animation: `fadeUp ${0.3 + i * 0.07}s ease`
                }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9 }}>
                  <span style={{ fontSize: 24 }}>{risk.emoji}</span>
                  <div>
                    <div style={{ fontFamily: F.display, fontSize: 16, fontWeight: 700, color: C.textBright }}>{risk.name}</div>
                    <div style={{ fontSize: 10, fontFamily: F.mono, color: risk.color, letterSpacing: 1 }}>{risk.sub.toUpperCase()}</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, background: C.bg, padding: "2px 6px", borderRadius: 3 }}>
                    📅 {risk.weeks} Weeks
                  </span>
                  <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, background: C.bg, padding: "2px 6px", borderRadius: 3 }}>
                    🔥 {risk.crisisCount} Crises
                  </span>
                  <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, background: C.bg, padding: "2px 6px", borderRadius: 3 }}>
                    🎲 ×{risk.simulEvents} Simul
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
