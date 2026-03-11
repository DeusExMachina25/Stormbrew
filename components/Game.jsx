import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { C, F, cl } from "../constants/tokens";
import { CRISES, STRATEGIES, buildSchedule } from "../constants/gameData";
import { RANDOM_EVENTS, NEWS_POOL } from "../constants/events";
import GeoMap from "./GeoMap";
import NewsTicker from "./NewsTicker";
import StrategySimulator from "./StrategySimulator";
import CrisisCard from "./CrisisCard";
import RandomEventCard from "./RandomEventCard";
import EndScreen from "./EndScreen";
import EndGameReport from "./EndGameReport";
import { buildTimeline } from "../utils/analyticsEngine";

const zSt = z =>
  z < 1.23
    ? { l: "BANKRUPT", c: C.red, bg: C.redDim }
    : z < 2.9
    ? { l: "GREY ZONE", c: C.amber, bg: C.amberDim }
    : { l: "SAFE", c: C.green, bg: C.greenDim };

export default function Game({ role, riskLevel, onMenu, onNextLevel }) {
  const [week, setWeek] = useState(1);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [z, setZ] = useState(2.4);
  const [budget, setBudget] = useState(role.startingBudget);
  const [resolved, setResolved] = useState({});
  const [chosenOpts, setChosenOpts] = useState({});
  const [unlocked, setUnlocked] = useState([]);
  const [decisions, setDecisions] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [selectedCity, setSelectedCity] = useState(null);
  const [flashCities, setFlashCities] = useState([]);
  const [disruptedRoutes, setDisruptedRoutes] = useState([]);
  const [exportRoutes, setExportRoutes] = useState([]);
  const [geoTension, setGeoTension] = useState(riskLevel.id === 'low' ? 15 : riskLevel.id === 'moderate' ? 30 : riskLevel.id === 'high' ? 45 : 60);
  const [randomEvents, setRandomEvents] = useState([]);
  const [dismissedEvents, setDismissedEvents] = useState(new Set());
  const [newsItems] = useState(() => [...NEWS_POOL].sort(() => Math.random() - 0.5).slice(0, 12));
  const [showSimulator, setShowSimulator] = useState(false);
  const [weeklyRevenue, setWeeklyRevenue] = useState(38000);
  const [morale, setMorale] = useState(75);
  const [currentStrategy, setCurrentStrategy] = useState("balanced");
  const [usedLevers, setUsedLevers] = useState([]);
  const [strategyLog, setStrategyLog] = useState([]);
  // ── analytics tracking ──────────────────────────────────
  const [cashHistory, setCashHistory] = useState([role.startingBudget]);
  const [zHistory, setZHistory] = useState([2.4]);
  const [costBreakdown, setCostBreakdown] = useState([]);
  const [showReport, setShowReport] = useState(false);
  // ── per-week running accumulators (for cost breakdown) ──
  const [weekRevAcc, setWeekRevAcc] = useState(0);
  const [weekCostAcc, setWeekCostAcc] = useState(0);
  const budgetRef = useRef(role.startingBudget);
  const zRef = useRef(2.4);

  useEffect(() => { budgetRef.current = budget; }, [budget]);
  useEffect(() => { zRef.current = z; }, [z]);

  const schedule = useMemo(() => buildSchedule(riskLevel), [riskLevel]);
  const activeCrisisEntry = schedule.find(c => c.w === week && !resolved[c.id]);
  const activeCrisis = activeCrisisEntry ? CRISES[activeCrisisEntry.id] : null;

  const inventory = useMemo(() => ({
    hops: cl(Math.round(role.startingBudget / 120 - (week - 1) * 55 + (disruptedRoutes.includes("hops") ? -220 : 0)), 20, 1200),
    kegs: cl(Math.round(340 - (week - 1) * 15 + (disruptedRoutes.includes("kegs") ? -80 : 0)), 10, 400),
    bottles: cl(Math.round(9200 - (week - 1) * 320 + (disruptedRoutes.includes("bottles") ? -2500 : 0)), 800, 12000),
  }), [week, disruptedRoutes, role.startingBudget]);

  // Auto-pause on scripted crisis
  useEffect(() => {
    if (activeCrisis && !resolved[activeCrisis.id]) {
      setRunning(false);
      setPaused(true);
      if (activeCrisis.affectedCity) { setFlashCities([activeCrisis.affectedCity]); setSelectedCity(activeCrisis.affectedCity); }
      if (activeCrisis.affectedRoute) setDisruptedRoutes(prev => [...new Set([...prev, activeCrisis.affectedRoute])]);
    }
  }, [week, activeCrisis?.id]);

  // Random events engine
  useEffect(() => {
    if (!running || paused) return;
    if (Math.random() < riskLevel.eventRate / 10) {
      const available = RANDOM_EVENTS.filter(e => !dismissedEvents.has(e.id));
      const pick = available[Math.floor(Math.random() * available.length)];
      if (!pick) return;
      let shouldPause = false;
      setRandomEvents(prev => {
        if (prev.length >= riskLevel.maxSimulEvents) return prev;
        shouldPause = true;
        return [...prev.filter(e => e.id !== pick.id), pick];
      });
      if (shouldPause) {
        setRunning(false);
        setPaused(true);
        if (pick.id.includes("suez") || pick.id.includes("istanbul") || pick.id.includes("beirut") || pick.id.includes("south_china")) {
          setGeoTension(t => cl(t + 15, 0, 100));
        }
      }
    }
  }, [week, running, paused, dismissedEvents, riskLevel.eventRate, riskLevel.maxSimulEvents]);

  // Sim tick
  useEffect(() => {
    if (!running || paused || gameOver) return;
    const id = setInterval(() => {
      const opex = Math.round(2100 + (Math.random() - 0.4) * 800);
      const rev = Math.round(weeklyRevenue * 0.7 + (Math.random() - 0.4) * 3800);
      const orders = Math.round(1200 + Math.random() * 400);
      const hold = Math.round(400 + Math.random() * 200);
      const nextZ = cl(zRef.current + (Math.random() - 0.515) * 0.12, 0.7, 3.8);
      const nextBudget = cl(budgetRef.current - opex - orders - hold + rev, 1000, 999999);

      setWeek(w => { if (w >= riskLevel.weeks) { setRunning(false); return w; } return w + 1; });
      if (nextZ < 1.23) { setRunning(false); setGameOver(true); }
      zRef.current = nextZ;
      budgetRef.current = nextBudget;
      setZ(nextZ);
      setBudget(nextBudget);
      setMorale(m => cl(m + (Math.random() - 0.5) * 4, 20, 100));
      setDisruptedRoutes(prev => prev.filter(() => Math.random() > 0.18));
      setGeoTension(t => cl(t + (Math.random() - 0.6) * 3, 0, 100));

      // Record history for analytics
      setCashHistory(h => [...h, nextBudget]);
      setZHistory(h => [...h, nextZ]);
      setCostBreakdown(bd => {
        const w = bd.length + 1;
        return [...bd, { week: w, opex, holding: hold, orderCost: orders, crisis: 0, revenue: rev, netCash: nextBudget, z: nextZ, event: null }];
      });
    }, 3000);
    return () => clearInterval(id);
  }, [running, paused, gameOver, riskLevel.weeks, weeklyRevenue]);

  useEffect(() => {
    if (week >= riskLevel.weeks && !running && !gameOver) setGameOver(true);
  }, [week, running, gameOver, riskLevel.weeks]);

  const handleRestart = useCallback(() => {
    setWeek(1); setRunning(false); setPaused(false); setZ(2.4);
    setBudget(role.startingBudget); budgetRef.current = role.startingBudget; zRef.current = 2.4; setResolved({}); setChosenOpts({});
    setUnlocked([]); setDecisions(0); setGameOver(false);
    setFlashCities([]); setDisruptedRoutes([]); setExportRoutes([]);
    setRandomEvents([]); setDismissedEvents(new Set());
    setGeoTension(riskLevel.id === 'low' ? 15 : riskLevel.id === 'moderate' ? 30 : riskLevel.id === 'high' ? 45 : 60); setCurrentStrategy("balanced");
    setUsedLevers([]); setStrategyLog([]); setWeeklyRevenue(38000); setMorale(75);
    setCashHistory([role.startingBudget]); setZHistory([2.4]); setCostBreakdown([]);
    setShowReport(false); setWeekRevAcc(0); setWeekCostAcc(0);
  }, [role, riskLevel]);

  const handleCrisisDecision = useCallback((opt) => {
    setBudget(b => cl(b - opt.cost, 0, 999999));
    setZ(prev => cl(prev + opt.zDelta, 0.7, 3.9));
    setResolved(r => ({ ...r, [activeCrisis.id]: true }));
    setChosenOpts(c => ({ ...c, [activeCrisis.id]: opt }));
    setDecisions(d => d + 1);
    setPaused(false);
    setRunning(true);
    setFlashCities([]);
    setDisruptedRoutes([]);
    const unlockMap = { hop_quarantine: "zScore", zythos: "fanChart", alps_closure: "density", eu_tariff: "zScore", cyber_attack: "density", singapore_customs: "zScore" };
    const panel = unlockMap[activeCrisis.id];
    if (panel && !unlocked.includes(panel)) setUnlocked(prev => [...prev, panel]);
  }, [activeCrisis, unlocked]);

  const handleRandomAccept = useCallback((event) => {
    setBudget(b => cl(b - (event.effect.cost || 0) + (event.effect.revenue || 0), 0, 999999));
    setZ(prev => cl(prev + (event.effect.zDelta || 0), 0.7, 3.9));
    if (event.effect.routeUnlock) setExportRoutes(prev => [...new Set([...prev, event.effect.routeUnlock])]);
    if (event.effect.revenue) setWeeklyRevenue(w => w + (event.effect.revenue || 0) * 0.4);
    setRandomEvents(prev => prev.filter(e => e.id !== event.id));
    setDismissedEvents(prev => new Set([...prev, event.id]));
    if (randomEvents.filter(e => e.id !== event.id).length === 0) { setPaused(false); setRunning(true); }
  }, [randomEvents]);

  const handleRandomDecline = useCallback((event) => {
    if (event.effect.zDelta < 0) setZ(prev => cl(prev + (event.effect.zDelta || 0), 0.7, 3.9));
    if (event.type !== "opportunity" && event.effect.cost) setBudget(b => cl(b - event.effect.cost, 0, 999999));
    if (event.effect.routeBlock) setDisruptedRoutes(prev => [...new Set([...prev, event.effect.routeBlock])]);
    setRandomEvents(prev => prev.filter(e => e.id !== event.id));
    setDismissedEvents(prev => new Set([...prev, event.id]));
    if (randomEvents.filter(e => e.id !== event.id).length === 0) { setPaused(false); setRunning(true); }
  }, [randomEvents]);

  const handleLever = useCallback((lev) => {
    setBudget(b => cl(b - lev.cost + (lev.revenueGain || 0), 0, 999999));
    setZ(prev => cl(prev + lev.zDelta, 0.7, 3.9));
    if (lev.moraleHit) setMorale(m => cl(m - lev.moraleHit, 0, 100));
    if (lev.revenueLoss) setWeeklyRevenue(w => Math.max(w - lev.revenueLoss, 0));
    if (lev.revenueGain) setWeeklyRevenue(w => w + lev.revenueGain * 0.3);
    if (lev.oneTime) setUsedLevers(prev => [...prev, lev.id]);
    if (lev.id === "air_freight" || lev.id === "dual_source") setDisruptedRoutes([]);
    setStrategyLog(prev => [{ week, action: `⚡ ${lev.label}`, ...lev }, ...prev].slice(0, 8));
  }, [week]);

  const handleStrategyChange = useCallback((newStrat, cost) => {
    setBudget(b => cl(b - cost, 0, 999999));
    setCurrentStrategy(newStrat);
    setStrategyLog(prev => [{ week, action: `🔄 Switched to ${STRATEGIES.find(s => s.id === newStrat)?.label}` }, ...prev].slice(0, 8));
  }, [week]);

  const rapiRaw = budget > 0 ? (budget / role.startingBudget) * Math.log(Math.max(0.01, z)) : 0;
  const grade = rapiRaw > 0.6 ? "A" : rapiRaw > 0.35 ? "B" : rapiRaw > 0.15 ? "C" : "D";
  const gradeColor = rapiRaw > 0.6 ? C.green : rapiRaw > 0.35 ? C.amber : rapiRaw > 0.15 ? C.orange : C.red;
  const st = zSt(z);
  const completedCrises = schedule.filter(c => resolved[c.id]).length;
  const allActiveRoutes = ["hops", "kegs", "bottles"];
  const curStrat = STRATEGIES.find(s => s.id === currentStrategy) || STRATEGIES[1];

  return (
    <div style={{ background: C.bg, minHeight: "100vh", color: C.text, fontFamily: F.ui }}>
      <style>{`*{box-sizing:border-box;}body{margin:0;} @keyframes blink{0%,100%{opacity:1}50%{opacity:0.3}} @keyframes crisisIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}} @keyframes popIn{from{opacity:0;transform:scale(0.92)}to{opacity:1;transform:none}}`}</style>

      {gameOver && !showReport && (
        <div style={{ position: "fixed", inset: 0, zIndex: 500, background: "rgba(2,4,8,0.94)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ width: "100%", maxWidth: 520 }}>
            <EndScreen z={z} budget={budget} decisions={decisions} role={role} riskLevel={riskLevel} onRestart={handleRestart} onNextLevel={onNextLevel} onMenu={onMenu} />
            <div style={{ marginTop: 10, display: "flex", justifyContent: "center" }}>
              <button onClick={() => setShowReport(true)}
                style={{ background: "linear-gradient(135deg, #1D4ED8, #0F766E)", border: "none", color: "#E8F0FA", padding: "10px 26px", borderRadius: 8, fontFamily: "'IBM Plex Mono',monospace", fontSize: 12, fontWeight: 700, cursor: "pointer", letterSpacing: 1 }}>
                📊 VIEW FULL ANALYTICS REPORT
              </button>
            </div>
          </div>
        </div>
      )}

      {showReport && (() => {
        // Build events list from crises resolved during this game
        const events = schedule
          .filter(c => chosenOpts[c.id])
          .map(c => {
            const crisis = CRISES[c.id];
            const chosenOpt = chosenOpts[c.id];
            return {
              id: crisis.id, week: c.w, icon: crisis.icon, title: crisis.title,
              type: crisis.type, color: crisis.color,
              options: crisis.options ?? [],
              choice: chosenOpt,
            };
          });
        const timeline = buildTimeline({
          startBudget: role.startingBudget, startZ: 2.4,
          cashHistory, zHistory, costBreakdown,
        });
        return (
          <EndGameReport
            timeline={timeline}
            events={events}
            budget={role.startingBudget}
            role={role}
            riskLevel={riskLevel}
            onClose={() => setShowReport(false)}
          />
        );
      })()}

      {showSimulator && (
        <StrategySimulator
          budget={budget} z={z}
          onClose={() => setShowSimulator(false)}
          currentStrategy={currentStrategy}
          onStrategyChange={(s, c) => { handleStrategyChange(s, c); setShowSimulator(false); }}
          usedLevers={usedLevers}
          onLever={(l) => { handleLever(l); }}
          morale={morale}
        />
      )}

      {/* Header */}
      <div style={{ background: C.panel, borderBottom: `1px solid ${C.border}`, padding: "8px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={onMenu} style={{ background: "none", border: `1px solid ${C.border}`, color: C.textDim, padding: "4px 10px", borderRadius: 5, fontFamily: F.mono, fontSize: 10, cursor: "pointer" }}>← Menu</button>
          <div>
            <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 1.5 }}>{role?.emoji || "👔"} {role?.title?.toUpperCase() || "DIRECTOR"} · {riskLevel?.name?.toUpperCase() || "STANDARD"} RISK</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ background: st.bg, border: `1px solid ${st.c}44`, borderRadius: 18, padding: "4px 11px", fontFamily: F.mono, fontSize: 11, color: st.c, fontWeight: 700 }}>ζ {z.toFixed(2)} · {st.l}</div>
          <div style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 18, padding: "4px 11px", fontFamily: F.mono, fontSize: 11, color: budget < role.startingBudget * 0.3 ? C.red : C.green }}>💰 ${Math.round(budget / 1000)}k</div>
          <div style={{ background: `${curStrat.color}18`, border: `1px solid ${curStrat.color}44`, borderRadius: 18, padding: "4px 11px", fontFamily: F.mono, fontSize: 10, color: curStrat.color }}>{curStrat.icon} {curStrat.label}</div>
          {paused && <div style={{ background: C.redDim, border: `1px solid ${C.red}44`, borderRadius: 18, padding: "4px 11px", fontFamily: F.mono, fontSize: 10, color: C.red, animation: "blink 1.5s infinite" }}>⏸ PAUSED</div>}
          <div style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 18, padding: "4px 11px", fontFamily: F.mono, fontSize: 10, color: C.textDim }}>Wk {week}/{riskLevel.weeks}</div>
        </div>
        <div style={{ display: "flex", gap: 7 }}>
          <button onClick={() => setShowSimulator(true)} style={{ background: `${C.purple}20`, border: `1px solid ${C.purple}60`, color: C.purple, padding: "6px 14px", borderRadius: 7, fontFamily: F.ui, fontSize: 12, cursor: "pointer", fontWeight: 700 }}>🎛️ Simulator</button>
          <button onClick={() => { if (!paused) setRunning(r => !r); }} disabled={paused || gameOver || week >= riskLevel.weeks}
            style={{ background: running ? C.redDim : C.blueD, color: running ? C.red : C.textBright, border: `1px solid ${running ? C.red : C.blue}`, padding: "6px 16px", borderRadius: 7, fontFamily: F.ui, fontSize: 12, cursor: "pointer", fontWeight: 700, opacity: paused ? 0.4 : 1, transition: "all 0.2s" }}>
            {running ? "⏸ Pause" : "▶ Run Sim"}
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ height: 3, background: C.panel }}>
        <div style={{ height: "100%", width: `${(week / riskLevel.weeks) * 100}%`, background: `linear-gradient(90deg,${C.blue},${C.teal})`, transition: "width 0.8s ease" }} />
      </div>

      <NewsTicker items={newsItems} />

      {paused && (activeCrisis || randomEvents.length > 0) && (
        <div style={{ background: `linear-gradient(90deg,${C.redDim},transparent)`, borderBottom: `1px solid ${C.red}44`, padding: "7px 22px", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 14, animation: "blink 1s infinite" }}>⏸</span>
          <span style={{ fontFamily: F.mono, fontSize: 10, color: C.red, letterSpacing: 0.8 }}>
            SIMULATION PAUSED — {randomEvents.length > 0 ? `${randomEvents.length} event${randomEvents.length > 1 ? "s" : ""} awaiting response` : activeCrisis?.title.toUpperCase()} — Resolve to continue
          </span>
          <button onClick={() => setShowSimulator(true)} style={{ marginLeft: "auto", background: `${C.purple}20`, border: `1px solid ${C.purple}50`, color: C.purple, padding: "4px 12px", borderRadius: 5, fontFamily: F.mono, fontSize: 10, cursor: "pointer" }}>🎛️ Open Simulator</button>
        </div>
      )}

      {/* Main layout */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 400px", gap: 0, height: "calc(100vh - 108px)", overflow: "hidden" }}>

        {/* LEFT: Map + KPIs */}
        <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ padding: "10px 14px 6px", flex: "0 0 auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2 }}>🗺️ GLOBAL SUPPLY CHAIN MAP</div>
              <div style={{ display: "flex", gap: 6 }}>
                {exportRoutes.length > 0 && <span style={{ fontSize: 9, fontFamily: F.mono, color: C.yellow, background: `${C.yellow}18`, padding: "2px 7px", borderRadius: 4 }}>📦 {exportRoutes.length} export route{exportRoutes.length > 1 ? "s" : ""}</span>}
                {disruptedRoutes.length > 0 && <span style={{ fontSize: 9, fontFamily: F.mono, color: C.red, background: C.redDim, padding: "2px 7px", borderRadius: 4 }}>⚠ {disruptedRoutes.length} disrupted</span>}
              </div>
            </div>
            <GeoMap activeRoutes={allActiveRoutes} disruptedRoutes={disruptedRoutes} selectedCity={selectedCity} onSelectCity={setSelectedCity} exportRoutes={exportRoutes} flashCities={flashCities} geoTension={geoTension} />
          </div>

          {/* KPIs */}
          <div style={{ padding: "0 14px 10px", display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 7, flex: "0 0 auto" }}>
            {[
              { l: "Cash", v: `$${Math.round(budget / 1000)}k`, s: `/$${role.startingBudget / 1000}k`, c: budget < role.startingBudget * 0.3 ? C.red : C.green },
              { l: "RAPI Grade", v: grade, s: `${cl(rapiRaw, 0, 1).toFixed(3)}`, c: gradeColor },
              { l: "Revenue/wk", v: `$${Math.round(weeklyRevenue / 1000)}k`, s: "inflow", c: C.teal },
              { l: "Morale", v: `${Math.round(morale)}%`, s: morale < 40 ? "Critical" : morale < 65 ? "Low" : "Good", c: morale < 40 ? C.red : morale < 65 ? C.amber : C.green },
            ].map(x => (
              <div key={x.l} style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 7, padding: "8px 10px" }}>
                <div style={{ fontSize: 8, fontFamily: F.mono, color: C.textDim, letterSpacing: 1, marginBottom: 2 }}>{x.l}</div>
                <div style={{ fontFamily: F.display, fontSize: 18, fontWeight: 700, color: x.c }}>{x.v}</div>
                <div style={{ fontSize: 8, fontFamily: F.mono, color: C.textDim }}>{x.s}</div>
              </div>
            ))}
          </div>

          {/* Strategy + Tension row */}
          <div style={{ padding: "0 14px 10px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7, flex: "0 0 auto" }}>
            <div style={{ background: C.panel2, border: `1px solid ${curStrat.color}44`, borderRadius: 8, padding: "9px 11px" }}>
              <div style={{ fontSize: 8, fontFamily: F.mono, color: C.textDim, letterSpacing: 1, marginBottom: 5 }}>📋 ORDERING POLICY</div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span style={{ fontSize: 16 }}>{curStrat.icon}</span>
                  <div style={{ fontFamily: F.ui, fontSize: 12, fontWeight: 700, color: curStrat.color }}>{curStrat.label}</div>
                </div>
                <button onClick={() => setShowSimulator(true)} style={{ background: `${curStrat.color}20`, border: `1px solid ${curStrat.color}55`, color: curStrat.color, padding: "3px 9px", borderRadius: 5, fontFamily: F.mono, fontSize: 9, cursor: "pointer" }}>Change →</button>
              </div>
              <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, marginTop: 4 }}>{curStrat.orderRate || "custom"}/wk · {curStrat.safetyStock ? (curStrat.safetyStock * 100).toFixed(0) + "%" : "custom"} safety</div>
            </div>
            <div style={{ background: C.panel2, border: `1px solid ${geoTension > 60 ? C.red : geoTension > 30 ? C.amber : C.border}`, borderRadius: 8, padding: "9px 11px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                <div style={{ fontSize: 8, fontFamily: F.mono, color: C.textDim, letterSpacing: 1 }}>🌍 GEO TENSION</div>
                <span style={{ fontSize: 9, fontFamily: F.mono, color: geoTension > 60 ? C.red : geoTension > 30 ? C.amber : C.green, fontWeight: 700 }}>{Math.round(geoTension)}%</span>
              </div>
              <div style={{ height: 5, background: C.border, borderRadius: 3 }}>
                <div style={{ height: "100%", width: `${geoTension}%`, background: geoTension > 60 ? C.red : geoTension > 30 ? C.amber : C.green, borderRadius: 3, transition: "width 0.8s" }} />
              </div>
              <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, marginTop: 4 }}>
                {geoTension > 60 ? "⚠ High: route disruptions likely" : geoTension > 30 ? "Instability detected. Monitor." : "Nominal."}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Operations panel */}
        <div style={{ borderLeft: `1px solid ${C.border}`, background: C.panel, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ padding: "10px 14px", borderBottom: `1px solid ${C.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
            <div style={{ fontFamily: F.ui, fontSize: 13, fontWeight: 700, color: C.textBright }}>Operations Centre</div>
            <span style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, background: C.panel2, padding: "3px 7px", borderRadius: 3 }}>Wk {week} · {completedCrises}/{schedule.length} crises</span>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: "10px 13px", display: "flex", flexDirection: "column", gap: 10 }}>

            {/* Random events */}
            {randomEvents.length > 0 && (
              <div>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.orange, letterSpacing: 2, marginBottom: 7 }}>⚡ EVENTS — {randomEvents.length} RESPONSE NEEDED</div>
                {randomEvents.map(ev => <RandomEventCard key={ev.id} event={ev} onAccept={handleRandomAccept} onDecline={handleRandomDecline} />)}
              </div>
            )}

            {/* Active crisis */}
            {activeCrisis && !resolved[activeCrisis.id] && (
              <div>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.red, letterSpacing: 2, marginBottom: 7 }}>🚨 CRISIS — WEEK {week}</div>
                <CrisisCard crisis={activeCrisis} onDecision={handleCrisisDecision} budget={budget} z={z} />
              </div>
            )}

            {/* Inventory */}
            <div>
              <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 7 }}>📦 INVENTORY</div>
              {[
                { icon: "🌿", n: "Hops", v: inventory.hops, max: 1200, u: "kg", c: C.hopGreen, route: "hops", city: "ljubljana" },
                { icon: "🛢️", n: "Kegs", v: inventory.kegs, max: 400, u: "units", c: C.kegBlue, route: "kegs", city: "ghent" },
                { icon: "🍾", n: "Bottles", v: inventory.bottles, max: 12000, u: "units", c: C.bottleAmber, route: "bottles", city: "antwerp" }
              ].map(x => {
                const pct = cl(x.v / x.max, 0, 1);
                const low = pct < 0.25;
                const dis = disruptedRoutes.includes(x.route);
                return (
                  <div key={x.n} style={{ background: C.panel2, border: `1px solid ${dis ? C.red : low ? C.amber : C.border}`, borderRadius: 7, padding: "8px 10px", marginBottom: 5, cursor: "pointer" }} onClick={() => setSelectedCity(x.city)}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <span style={{ fontSize: 14 }}>{x.icon}</span>
                        <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 600, color: C.textBright }}>{x.n}</span>
                        {dis && <span style={{ fontSize: 8, fontFamily: F.mono, color: C.red, background: C.redDim, padding: "1px 4px", borderRadius: 2 }}>DISRUPTED</span>}
                      </div>
                      <span style={{ fontFamily: F.mono, fontSize: 10, color: low ? C.red : x.c, fontWeight: 700 }}>{x.v.toLocaleString()} {x.u}</span>
                    </div>
                    <div style={{ height: 4, background: C.border, borderRadius: 2 }}>
                      <div style={{ height: "100%", width: `${pct * 100}%`, background: low ? C.red : x.c, borderRadius: 2, transition: "width 0.5s" }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Routes */}
            <div>
              <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 7 }}>🚚 ACTIVE ROUTES</div>
              <div style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 7, overflow: "hidden" }}>
                {[
                  { id: "hops", icon: "🌿", label: "Slovenia → Ghent (Hops)", weeks: 3 },
                  { id: "kegs", icon: "🛢️", label: "Hamburg → Ghent (Kegs)", weeks: 2 },
                  { id: "bottles", icon: "🍾", label: "Antwerp → Distribution (Bottles)", weeks: 1 },
                  ...exportRoutes.map(er => ({ id: er, icon: "📦", label: `Export: ${er}`, weeks: 4, optional: true }))
                ].map((r, i, arr) => {
                  const dis = disruptedRoutes.includes(r.id);
                  return (
                    <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 10px", borderBottom: i < arr.length - 1 ? `1px solid ${C.border}` : "none" }}>
                      <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
                        <span style={{ fontSize: 13 }}>{r.icon}</span>
                        <div>
                          <div style={{ fontSize: 10, fontFamily: F.ui, color: C.text }}>{r.label}</div>
                          <div style={{ fontSize: 8, fontFamily: F.mono, color: C.textDim }}>{r.weeks}wk lead</div>
                        </div>
                      </div>
                      <span style={{ fontSize: 9, fontFamily: F.mono, color: dis ? C.red : C.green, fontWeight: 700 }}>{dis ? "⚠ DISRUPTED" : "● ACTIVE"}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Strategy action log */}
            {strategyLog.length > 0 && (
              <div>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 7 }}>🎛️ STRATEGY LOG</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {strategyLog.slice(0, 4).map((l, i) => (
                    <div key={i} style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 6, padding: "6px 9px", display: "flex", gap: 7, alignItems: "center" }}>
                      <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim }}>Wk {l.week}</div>
                      <div style={{ fontSize: 11, fontFamily: F.ui, color: C.text }}>{l.action}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Insights */}
            {["zScore", "density"].some(p => unlocked.includes(p)) && (
              <div>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 7 }}>📈 INSIGHTS</div>
                {unlocked.includes("zScore") && (
                  <div style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 7, padding: "9px 11px", marginBottom: 6 }}>
                    <div style={{ fontSize: 11, fontFamily: F.ui, fontWeight: 700, color: C.textBright, marginBottom: 6 }}>Altman Z-Score Breakdown</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                      {[["X₁ Working Cap", "0.31"], ["X₂ Retained Earn", "0.18"], ["X₃ EBIT/Assets", "0.09"], ["X₄ Equity/Liab", "1.42"]].map(([l, v]) => (
                        <div key={l} style={{ background: C.panel, borderRadius: 4, padding: "5px 7px", display: "flex", justifyContent: "space-between" }}>
                          <span style={{ fontSize: 9, color: C.textDim, fontFamily: F.mono }}>{l}</span>
                          <span style={{ fontSize: 10, color: C.blue, fontFamily: F.mono, fontWeight: 700 }}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {unlocked.includes("density") && (
                  <div style={{ background: C.panel2, border: `1px solid ${C.border}`, borderRadius: 7, padding: "9px 11px" }}>
                    <div style={{ fontSize: 11, fontFamily: F.ui, fontWeight: 700, color: C.textBright, marginBottom: 6 }}>Risk Distribution</div>
                    <div style={{ display: "flex", gap: 7 }}>
                      {[{ l: "P(Bankrupt)", v: "28.4%", c: C.red }, { l: "VaR 95%", v: "$22k", c: C.amber }, { l: "Median", v: "$64k", c: C.green }].map(x => (
                        <div key={x.l} style={{ flex: 1, background: C.panel, borderRadius: 4, padding: "6px", textAlign: "center" }}>
                          <div style={{ fontFamily: F.mono, fontSize: 14, color: x.c, fontWeight: 700 }}>{x.v}</div>
                          <div style={{ fontSize: 8, color: C.textDim, marginTop: 1 }}>{x.l}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Crisis timeline */}
            <div>
              <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 7 }}>⏱ CRISIS TIMELINE</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {schedule.map(c => {
                  const crisis = CRISES[c.id];
                  const done = resolved[c.id];
                  const curr = c.w === week && !done;
                  const future = c.w > week;
                  return (
                    <div key={c.id} style={{ display: "flex", gap: 7, alignItems: "center", padding: "5px 8px", borderRadius: 6, background: curr ? `${C.red}18` : done ? `${C.green}0a` : C.panel2, border: `1px solid ${curr ? C.red : done ? C.green : C.border}` }}>
                      <div style={{ width: 22, height: 22, borderRadius: "50%", background: done ? C.green : curr ? C.red : C.border, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, flexShrink: 0 }}>
                        {done ? "✓" : curr ? crisis?.icon : future && c.w > week + 3 ? "?" : crisis?.icon}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 10, fontFamily: F.ui, fontWeight: 600, color: done ? C.green : curr ? C.red : C.textDim, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {future && c.w > week + 2 ? "????? UNKNOWN EVENT" : crisis?.title}
                        </div>
                        <div style={{ fontSize: 8, fontFamily: F.mono, color: C.textDim }}>Wk {c.w}{done ? " · resolved" : curr ? " · ACTIVE" : ""}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Decision log */}
            {Object.keys(resolved).length > 0 && (
              <div>
                <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim, letterSpacing: 2, marginBottom: 7 }}>✅ DECISION LOG</div>
                {schedule.filter(c => resolved[c.id]).slice(-4).map(c => {
                  const crisis = CRISES[c.id];
                  const opt = chosenOpts[c.id];
                  return (
                    <div key={c.id} style={{ background: C.panel2, border: `1px solid ${C.green}30`, borderRadius: 6, padding: "7px 9px", marginBottom: 4, display: "flex", gap: 7 }}>
                      <span style={{ fontSize: 14 }}>{crisis?.icon}</span>
                      <div>
                        <div style={{ fontSize: 10, fontFamily: F.ui, color: C.green, fontWeight: 600 }}>{opt?.label}</div>
                        <div style={{ fontSize: 9, fontFamily: F.mono, color: C.textDim }}>Wk {c.w} · −${opt?.cost?.toLocaleString() || 0} · ζ {opt?.zDelta >= 0 ? "+" : ""}{opt?.zDelta?.toFixed(1)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
