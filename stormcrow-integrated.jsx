import { useState, useEffect, useCallback, useMemo, useRef } from "react";

/* ═══════════════════════════════════════════════════════════════════
   § 1  DESIGN TOKENS
═══════════════════════════════════════════════════════════════════ */
const C = {
  bg:"#07090F", surface:"#0D1117", panel:"#111827", panel2:"#161E2E",
  border:"#1C2A3E", borderHi:"#2A3F5C",
  text:"#B8C5D6", textDim:"#4A5E72", textBright:"#E8F0FA",
  blue:"#3B82F6", blueD:"#1D4ED8", blueFaint:"#0F1E3A",
  teal:"#14B8A6", tealFaint:"#071E1C",
  green:"#22C55E", greenFaint:"#0A1F10",
  amber:"#F59E0B", amberFaint:"#1F1400",
  orange:"#F97316", orangeFaint:"#1F0D00",
  red:"#EF4444", redFaint:"#1A0505",
  purple:"#A855F7", purpleFaint:"#160B24",
  cyan:"#06B6D4", pink:"#EC4899", lime:"#84CC16",
  hopGreen:"#4ADE80", kegBlue:"#60A5FA", bottleAmber:"#FBBF24",
  stratC:  "#3B82F6",  // conservative
  stratB:  "#14B8A6",  // balanced
  stratAg: "#F97316",  // aggressive
  stratCu: "#A855F7",  // custom
};
const F={
  ui:"'IBM Plex Sans','Segoe UI',system-ui,sans-serif",
  mono:"'IBM Plex Mono','JetBrains Mono',monospace",
  display:"'Barlow Condensed','Oswald',sans-serif",
};

/* ═══════════════════════════════════════════════════════════════════
   § 2  SHARED MATHEMATICAL CONSTANTS  (used by BOTH game tick AND sim)
═══════════════════════════════════════════════════════════════════ */
const K = {
  PRICE_PER_UNIT:      8.50,   // revenue per unit sold
  ORDER_COST_PER_UNIT: 4.20,   // variable procurement cost/unit
  HOLDING_COST_UNIT:   0.75,   // weekly holding cost/unit in stock
  BASE_OPEX:           2000,   // fixed weekly overhead ($)
  OPEX_NOISE:          500,    // ± noise on opex
  DEMAND_BASE:         120,    // base weekly demand (units)
  DEMAND_NOISE:        0.25,   // ± fraction demand noise
  DISRUPTION_MULTI:    0.30,   // delivery fraction when disrupted
  Z_BANKRUPT:          1.23,
  Z_SAFE:              2.90,
};

/* helpers */
const cl   = (v,a,b) => Math.max(a, Math.min(b,v));
const rnd  = (lo,hi) => Math.random()*(hi-lo)+lo;
const seed = (s,lo,hi) => { let x=Math.sin(s+1)*10000; return lo+(x-Math.floor(x))*(hi-lo); };
const fmt$ = v => v>=1000?`$${(v/1000).toFixed(1)}k`:`$${Math.round(v)}`;
const fmtK = v => `${(v/1000).toFixed(1)}k`;
const zSt  = z => z<K.Z_BANKRUPT?{l:"BANKRUPT",c:C.red,bg:C.redFaint}:z<K.Z_SAFE?{l:"GREY ZONE",c:C.amber,bg:C.amberFaint}:{l:"SAFE",c:C.green,bg:C.greenFaint};

/* ═══════════════════════════════════════════════════════════════════
   § 3  ROLE DEFINITIONS  (replaces "levels")
═══════════════════════════════════════════════════════════════════ */
const ROLES = [
  {
    id:"intern", name:"Intern / Friend", emoji:"🎓",
    sub:"Chill intro run — here to learn",
    budget:120000, weeks:12, eventRate:0.10, maxSimulEvents:1,
    color:C.lime,
    crisisSchedule:[{w:4,id:"zythos"},{w:7,id:"bottling_jam"},{w:10,id:"hop_quarantine"}],
    infoLevel:"full",       // sees all hints
    description:"Low pressure, high guidance. Great for understanding the mechanics.",
  },
  {
    id:"ops_manager", name:"Operations Manager", emoji:"🏭",
    sub:"Primary Decision Mode — logistics focus",
    budget:90000, weeks:14, eventRate:0.28, maxSimulEvents:2,
    color:C.teal,
    crisisSchedule:[{w:2,id:"bottling_jam"},{w:5,id:"hop_quarantine"},{w:8,id:"alps_closure"},{w:11,id:"zythos"},{w:13,id:"eu_tariff"}],
    infoLevel:"standard",
    description:"Manage day-to-day supply chain decisions with moderate geopolitical pressure.",
  },
  {
    id:"sc_analyst", name:"Supply Chain Analyst", emoji:"📊",
    sub:"Primary Decision Mode — analytical depth",
    budget:70000, weeks:16, eventRate:0.48, maxSimulEvents:3,
    color:C.blue,
    crisisSchedule:[{w:2,id:"hop_quarantine"},{w:4,id:"eu_tariff"},{w:6,id:"alps_closure"},{w:8,id:"cyber_attack"},{w:10,id:"energy_crisis"},{w:12,id:"singapore_customs"},{w:14,id:"compound_storm"},{w:15,id:"zythos"}],
    infoLevel:"analyst",    // sees Monte Carlo, Z decomp, RAPI
    description:"Deep analytics mode. Every event shows full simulation comparison and risk metrics.",
  },
  {
    id:"cfo", name:"CEO / CFO", emoji:"💼",
    sub:"Financial dashboard — strategic overview",
    budget:55000, weeks:18, eventRate:0.65, maxSimulEvents:4,
    color:C.purple,
    crisisSchedule:[{w:1,id:"energy_crisis"},{w:3,id:"hop_quarantine"},{w:5,id:"eu_tariff"},{w:6,id:"compound_storm"},{w:8,id:"cyber_attack"},{w:10,id:"alps_closure"},{w:12,id:"bottling_jam"},{w:13,id:"singapore_customs"},{w:14,id:"compound_storm"},{w:16,id:"energy_crisis"},{w:17,id:"zythos"}],
    infoLevel:"cfo",        // financial-only view; reserved for external dashboard
    description:"Board-level view. Hardest difficulty. External CFO dashboard integration ready.",
  },
];

/* ═══════════════════════════════════════════════════════════════════
   § 4  ORDERING STRATEGIES
═══════════════════════════════════════════════════════════════════ */
const STRATEGIES = {
  conservative:{ id:"conservative", label:"Conservative", icon:"🛡️", color:C.stratC,  orderRate:150, safetyStock:0.30, desc:"High safety buffer — resilient to shocks. Higher holding cost." },
  balanced:    { id:"balanced",     label:"Balanced",     icon:"⚖️", color:C.stratB,  orderRate:120, safetyStock:0.18, desc:"Industry standard. Moderate buffer and moderate risk." },
  aggressive:  { id:"aggressive",   label:"Aggressive",   icon:"⚡", color:C.stratAg, orderRate:100, safetyStock:0.08, desc:"Lean inventory. Max revenue in calm periods; fragile under shocks." },
  custom:      { id:"custom",       label:"Custom",       icon:"🎛️", color:C.stratCu, orderRate:115, safetyStock:0.14, desc:"Configure your own rate and buffer." },
};

/* ═══════════════════════════════════════════════════════════════════
   § 5  MONTE CARLO ENGINE  (aligned with K.* constants)
═══════════════════════════════════════════════════════════════════ */
function runMC({ strategy, budget, z0, weeks=16, runs=120, disruptionWeeks=[] }) {
  const { orderRate, safetyStock } = strategy;
  const paths=[], metrics=[];

  for (let r=0; r<runs; r++) {
    let cash=budget, z=z0, inv=orderRate*safetyStock*6;
    let stockouts=0, totCost=0, totRev=0, bankrupt=false;
    const cashPath=[cash], zPath=[z];

    for (let w=0; w<weeks; w++) {
      const disrupted = disruptionWeeks.includes(w) || Math.random()<0.05;
      const deliveryQty = orderRate*(disrupted ? K.DISRUPTION_MULTI+Math.random()*0.2 : 0.88+Math.random()*0.24);
      inv = Math.max(0, inv+deliveryQty);

      const demand = K.DEMAND_BASE*(1 + orderRate/120 - 1)*(1 + rnd(-K.DEMAND_NOISE, K.DEMAND_NOISE));
      const filled = Math.min(inv, demand);
      if (filled < demand*0.92) { stockouts++; z=cl(z-rnd(0.02,0.07),0.3,4); }
      inv = Math.max(0, inv-filled);

      const rev     = filled * K.PRICE_PER_UNIT;
      const holding = inv    * K.HOLDING_COST_UNIT;
      const order   = deliveryQty * K.ORDER_COST_PER_UNIT + (disrupted?rnd(600,2200):0);
      const opex    = K.BASE_OPEX + rnd(-K.OPEX_NOISE, K.OPEX_NOISE);
      const wkCost  = holding + order + opex;

      totRev  += rev;
      totCost += wkCost;
      cash = cl(cash + rev - wkCost, -80000, 999999);
      z = cl(z + rnd(-0.07,0.055), 0.3, 4.0);

      if (z<K.Z_BANKRUPT||cash<-8000) { bankrupt=true; break; }
      cashPath.push(cash); zPath.push(z);
    }
    paths.push({ cashPath, zPath, bankrupt });
    metrics.push({ finalCash:cash, finalZ:z, stockouts, totCost, totRev, bankrupt });
  }

  const sortedCash = metrics.map(m=>m.finalCash).sort((a,b)=>a-b);
  const pct  = p  => sortedCash[Math.floor(p*runs/100)] ?? sortedCash[sortedCash.length-1];
  const mean = arr => arr.reduce((s,v)=>s+v,0)/arr.length;

  const bandData = Array.from({length:weeks+1},(_,i)=>{
    const vals = paths.map(p=>p.cashPath[Math.min(i,p.cashPath.length-1)]??p.cashPath[p.cashPath.length-1]).sort((a,b)=>a-b);
    const n=vals.length;
    return {w:i, p5:vals[Math.floor(0.05*n)]??0, p10:vals[Math.floor(0.10*n)]??0,
            p25:vals[Math.floor(0.25*n)]??0, p50:vals[Math.floor(0.50*n)]??0,
            p75:vals[Math.floor(0.75*n)]??0, p90:vals[Math.floor(0.90*n)]??0, p95:vals[Math.floor(0.95*n)]??0};
  });
  const zBands = Array.from({length:weeks+1},(_,i)=>{
    const vals=paths.map(p=>p.zPath[Math.min(i,p.zPath.length-1)]??p.zPath[p.zPath.length-1]).sort((a,b)=>a-b);
    const n=vals.length;
    return {w:i, p25:vals[Math.floor(0.25*n)]??0, p50:vals[Math.floor(0.50*n)]??0, p75:vals[Math.floor(0.75*n)]??0};
  });

  return {
    bandData, zBands,
    pBankrupt: metrics.filter(m=>m.bankrupt).length/runs,
    var95:pct(5), var90:pct(10), median:pct(50), p75:pct(75), p90:pct(90),
    avgCost:mean(metrics.map(m=>m.totCost)),
    avgRevenue:mean(metrics.map(m=>m.totRev)),
    avgStockouts:mean(metrics.map(m=>m.stockouts)),
    avgFinalZ:mean(metrics.map(m=>m.finalZ)),
    samplePaths:paths.slice(0,15),
  };
}

/* ═══════════════════════════════════════════════════════════════════
   § 6  CRISES & EVENTS DATA
═══════════════════════════════════════════════════════════════════ */
const CRISES = {
  hop_quarantine:{ id:"hop_quarantine",icon:"🚫",title:"Hop Shipment Quarantined",type:"critical",color:C.red,affectedRoute:"hops",affectedCity:"ljubljana",
    story:"Your Dragonleaf hops flagged at the Belgian border for phytosanitary inspection. Won't clear for 3 weeks.",consequence:"No hops → no beer. Production halts in 6 days.",
    options:[
      {id:"air", label:"Emergency Air Freight", cost:12400, icon:"✈️", zDelta:0.30, desc:"Fly hops from Frankfurt. Fast, expensive.", outcome:"Hops secured via Frankfurt. Brewing continues."},
      {id:"spot",label:"Spot Market",           cost:6800,  icon:"🤝", zDelta:0.10, desc:"Buy at 3× rate from local broker.",       outcome:"Spot hops acquired. Slight quality hit."},
      {id:"wait",label:"Wait It Out",           cost:4200,  icon:"⏳", zDelta:-0.40,desc:"Gamble on early clearance. High risk.",   outcome:"Stockout: $4,200 penalty. CFO furious."},
    ]},
  zythos:{ id:"zythos",icon:"🎉",title:"Zythos Festival Demand Surge",type:"high",color:C.amber,affectedRoute:null,affectedCity:"leuven",
    story:"Leuven's biggest beer festival in 2 weeks. Retailers ordering 34% above normal.",consequence:"Miss it and lose seasonal revenue AND bar relationships.",
    options:[
      {id:"full",   label:"Full Scale-Up",  cost:8000,  icon:"🏭", zDelta:0.50, desc:"Order all extra materials.",   outcome:"Festival fully supplied. Revenue +34%."},
      {id:"partial",label:"Partial (60%)", cost:3500,  icon:"⚖️", zDelta:0.20, desc:"Meet most demand.",            outcome:"Mostly served. Revenue +18%."},
      {id:"hold",   label:"Hold Position", cost:0,     icon:"🛡️", zDelta:-0.10,desc:"Protect cash. Miss festival.", outcome:"Missed major revenue window."},
    ]},
  alps_closure:{ id:"alps_closure",icon:"🏔️",title:"Brenner Pass Closed",type:"high",color:C.amber,affectedRoute:"hops",affectedCity:"munich",
    story:"Rockfall closed the Brenner Pass for 72h. Keg steel from Milan stuck for 2 weeks.",consequence:"62 kegs left. Production halts soon.",
    options:[
      {id:"france",  label:"Reroute via France", cost:4200,  icon:"🗺️", zDelta:0.15, desc:"Longer route, near on-time.",     outcome:"Rerouted. Kegs arrive 3 days late."},
      {id:"domestic",label:"Belgian Steel",      cost:9100,  icon:"🏗️", zDelta:0.35, desc:"Domestic source. No delay.",      outcome:"Local kegs. No disruption."},
      {id:"pivot",   label:"Bottles Only",       cost:-1200, icon:"🍾", zDelta:-0.05,desc:"Pivot production temporarily.",   outcome:"Keg clients unhappy but managed."},
    ]},
  bottling_jam:{ id:"bottling_jam",icon:"⚙️",title:"Bottling Line Failure",type:"medium",color:C.blue,affectedRoute:null,affectedCity:"leuven",
    story:"Mechanical fault jammed the bottling line. 18–36h repair. Supermarket order due tomorrow.",consequence:"Miss order = lose $8k/month supermarket contract.",
    options:[
      {id:"repair",  label:"Emergency Repair", cost:3200, icon:"🔧", zDelta:0.20, desc:"Overtime crew fixes in 6h.",      outcome:"Line fixed. Order fulfilled."},
      {id:"contract",label:"Contract Brewer",  cost:5500, icon:"🤝", zDelta:0.10, desc:"Outsource this batch.",           outcome:"Order filled. Contract retained."},
      {id:"delay",   label:"Delay Order",      cost:8000, icon:"📞", zDelta:-0.45,desc:"Notify supermarket. Risk loss.",  outcome:"Contract lost. Board meeting."},
    ]},
  eu_tariff:{ id:"eu_tariff",icon:"🏛️",title:"EU Import Tariff — 28%",type:"geopolitical",color:C.purple,affectedRoute:"hops",affectedCity:"ljubljana",
    story:"Brussels enacted a 28% tariff on Slovenian agricultural products. Hop costs spike overnight.",consequence:"Margins collapse unless you respond immediately.",
    options:[
      {id:"absorb", label:"Absorb Cost",      cost:14000, icon:"💸", zDelta:-0.30,desc:"Pay tariff. Protect relationships.",  outcome:"Margins compressed."},
      {id:"belgian",label:"Belgian Hops",     cost:7500,  icon:"🇧🇪", zDelta:0.10, desc:"Local hops. Tariff-free.",           outcome:"Recipe adjusted."},
      {id:"raise",  label:"Raise Prices 12%", cost:-3000, icon:"📈", zDelta:0.15, desc:"Pass tariff to customers.",          outcome:"Revenue protected. Some clients switch."},
    ]},
  cyber_attack:{ id:"cyber_attack",icon:"💻",title:"Ransomware Attack",type:"geopolitical",color:C.purple,affectedRoute:null,affectedCity:"leuven",
    story:"ERP system hit by ransomware. Inventory, orders, comms offline.",consequence:"Cannot track orders. Risk compounding failures.",
    options:[
      {id:"pay",   label:"Pay Ransom",        cost:18000, icon:"💰", zDelta:-0.10,desc:"Systems back in hours.",           outcome:"Restored. Insurance claim filed."},
      {id:"manual",label:"Manual Ops",        cost:4200,  icon:"📋", zDelta:-0.25,desc:"Paper-based for 5 days.",         outcome:"2 missed orders found. Survived."},
      {id:"ir",    label:"Incident Response", cost:9500,  icon:"🛡️", zDelta:0.20, desc:"Cybersec firm restores in 36h.",  outcome:"Clean recovery. No data loss."},
    ]},
  energy_crisis:{ id:"energy_crisis",icon:"⚡",title:"Energy Price Surge +60%",type:"critical",color:C.red,affectedRoute:null,affectedCity:"leuven",
    story:"European energy shock tripled industrial gas prices. Brewing costs +60% overnight.",consequence:"Operating margins go negative unless addressed.",
    options:[
      {id:"solar",  label:"Solar Contract",    cost:12000, icon:"☀️", zDelta:0.25, desc:"Fast-track renewable deal.",       outcome:"Energy locked in. Long-term win."},
      {id:"reduce", label:"Reduce Range",      cost:3500,  icon:"🍺", zDelta:0.0,  desc:"Brew only top-margin SKUs.",       outcome:"Simplified range. Margins protected."},
      {id:"passOn", label:"Raise Prices 20%",  cost:-2000, icon:"💶", zDelta:-0.10,desc:"Pass cost to market.",             outcome:"Revenue/unit up. Volume −18%."},
    ]},
  compound_storm:{ id:"compound_storm",icon:"🔥",title:"Compound Crisis: Strike + Storm",type:"critical",color:C.red,affectedRoute:"kegs",affectedCity:"ghent",
    story:"Trucker strike AND North Sea storm hit simultaneously. Kegs AND bottles blocked. 3 days of stock.",consequence:"Total production halt unless resolved in 24h.",
    options:[
      {id:"all_in", label:"Maximum Response", cost:19500, icon:"🚀", zDelta:0.40, desc:"Activate all emergency logistics.", outcome:"Supplies restored in 36h. Expensive."},
      {id:"triage", label:"Triage: Kegs Only",cost:9000,  icon:"🎯", zDelta:0.10, desc:"Focus budget on kegs.",            outcome:"Kegs secured. Bottles delayed."},
      {id:"accept", label:"Accept Stockout",  cost:12000, icon:"📉", zDelta:-0.45,desc:"Take the hit.",                   outcome:"Penalties mount. Reputation damaged."},
    ]},
  singapore_customs:{ id:"singapore_customs",icon:"🦁",title:"Singapore Customs Freeze",type:"geopolitical",color:C.cyan,affectedRoute:"export_singapore",affectedCity:"singapore",
    story:"Singapore froze all inbound alcohol pending new product registration. Asia hub offline.",consequence:"SE Asia distribution collapses. 3 markets lose supply.",
    options:[
      {id:"expedite",   label:"Expedite Registration", cost:11000, icon:"📋", zDelta:0.20, desc:"Regulatory specialists. 2-week fix.", outcome:"Registration complete. Hub restored."},
      {id:"reroute_hk", label:"Reroute via Hong Kong",  cost:7200,  icon:"🔄", zDelta:0.05, desc:"Alternative hub. Higher cost.",      outcome:"HK route working."},
      {id:"pause_asia", label:"Pause Asia Exports",     cost:0,     icon:"⏸",  zDelta:-0.20,desc:"Suspend until resolved.",           outcome:"Asian clients sourced alternatives."},
    ]},
};

const RANDOM_EVENTS = [
  {id:"egypt_buyer",    icon:"🏛️",title:"New Egyptian Buyer!",          type:"opportunity",color:C.amber,  desc:"Cairo Premium Hotels: 50 kegs/week, 3-week ship. +$8k/wk.", effect:{revenue:8000,cost:3500,zDelta:0.20,routeUnlock:"export_cairo"}},
  {id:"dubai_buyer",    icon:"✈️", title:"Dubai Luxury Deal!",           type:"opportunity",color:C.cyan,   desc:"Dubai airport lounges: 30 kegs/wk. 4-week lead.",           effect:{revenue:12000,cost:5000,zDelta:0.30,routeUnlock:"export_dubai"}},
  {id:"tokyo_buyer",    icon:"🍱", title:"Tokyo Craft Festival!",        type:"opportunity",color:C.pink,   desc:"Roppongi beer festival: 200 cases. Huge brand visibility.",  effect:{revenue:18000,cost:8000,zDelta:0.40,routeUnlock:"export_tokyo"}},
  {id:"newyork_bar",    icon:"🗽", title:"NYC Craft Beer Chain!",        type:"opportunity",color:C.blue,   desc:"Brooklyn Craft Co exclusive import rights. $20k/wk.",       effect:{revenue:20000,cost:9000,zDelta:0.40,routeUnlock:"export_newyork"}},
  {id:"suez_blocked",   icon:"🚢", title:"Suez Canal Disruption",        type:"geopolitical",color:C.red,   desc:"Container ship aground. Mediterranean exports delayed 2wk.", effect:{zDelta:-0.20,routeBlock:"export_cairo",cost:4000}},
  {id:"us_tariff",      icon:"🦅", title:"US 40% Beer Import Tariff",   type:"geopolitical",color:C.blue,  desc:"Washington imposes steep tariffs on European beer.",         effect:{zDelta:-0.25,routeBlock:"export_newyork",cost:7000}},
  {id:"north_sea_storm",icon:"⛈️", title:"North Sea Storm Force 9",     type:"weather",    color:C.teal,   desc:"Storm Freya: Rotterdam and Antwerp operations suspended.",   effect:{zDelta:-0.20,routeBlock:"bottles",cost:2200}},
  {id:"rhine_low",      icon:"🌊", title:"Rhine Critically Low",        type:"weather",    color:C.blue,   desc:"Drought dropped Rhine levels. Barge traffic disrupted.",     effect:{zDelta:-0.12,routeBlock:"kegs",cost:1600}},
  {id:"heatwave",       icon:"🌡️", title:"European Heatwave",           type:"weather",    color:C.orange, desc:"Record temperatures. Hop yield down 15%. Prices spiking.",  effect:{zDelta:-0.10,cost:3800}},
  {id:"eu_subsidy",     icon:"🇪🇺", title:"EU Brewery Export Grant",    type:"opportunity",color:C.green,  desc:"EU Cohesion Fund: €12k grant for Belgian SME exporters.",    effect:{revenue:12000,zDelta:0.15,cost:0}},
  {id:"competitor_fail",icon:"🍺", title:"Rival Brewery Collapses!",    type:"opportunity",color:C.green,  desc:"Brouwerij De Wolf bankrupt. Leuven bar contracts available.", effect:{revenue:9000,zDelta:0.25,cost:2000}},
  {id:"energy_spike",   icon:"⚡", title:"Gas Price Surge +40%",        type:"crisis",     color:C.red,    desc:"European TTF gas spiked. Brewing energy costs jump 40%.",    effect:{zDelta:-0.22,cost:5500}},
  {id:"ku_leuven",      icon:"🎓", title:"KU Leuven Graduation Week",   type:"opportunity",color:C.amber,  desc:"15,000 graduates celebrating. Local bar demand +40%.",       effect:{revenue:7000,zDelta:0.10,cost:1500}},
  {id:"rail_strike",    icon:"✊", title:"Deutsche Bahn Strike",        type:"strike",     color:C.orange, desc:"German rail 72h strike. Keg deliveries via Frankfurt delayed.",effect:{zDelta:-0.10,routeBlock:"kegs",cost:2000}},
];

const EMERGENCY_LEVERS = [
  {id:"air_freight",    icon:"✈️", label:"Emergency Air Freight",    cost:8500,  zDelta:0.25, desc:"Bypass blocked ground routes instantly.",          oneTime:true},
  {id:"spot_market",    icon:"🤝", label:"Spot Market Purchase",     cost:5200,  zDelta:0.10, desc:"Buy from broker at 2.5× market rate.",            oneTime:false},
  {id:"halt_exports",   icon:"🛑", label:"Halt All Exports",         cost:0,     zDelta:0.05, revenueLoss:8000, desc:"Redirect capacity to domestic.",  oneTime:false},
  {id:"hire_3pl",       icon:"👷", label:"Contract 3PL Logistics",   cost:6000,  zDelta:0.15, desc:"Third-party logistics firm for 2 weeks.",          oneTime:false},
  {id:"raise_prices",   icon:"📈", label:"Emergency Price +15%",     cost:-2500, zDelta:-0.05,revenueGain:6000, desc:"Protect margin. Some defections.", oneTime:false},
  {id:"bank_credit",    icon:"🏦", label:"Draw Emergency Credit",    cost:-15000,zDelta:-0.35,desc:"Borrow $15k. Buys time. Hurts Z-Score badly.",    oneTime:true},
  {id:"overtime",       icon:"⏰", label:"Mandatory Staff Overtime", cost:3200,  zDelta:0.08, moraleHit:15, desc:"Accelerate production. Morale hit.",  oneTime:false},
  {id:"dual_source",    icon:"🔄", label:"Activate Dual Sourcing",   cost:4800,  zDelta:0.20, desc:"Enable backup supplier. Reduces single-point risk.",oneTime:true},
];

const NEWS_POOL = [
  "⚡ EU energy futures hit 18-month high amid Russian pipeline talks",
  "🌡️ WMO warns above-average temperatures across Central Europe this season",
  "🍺 Belgian craft beer exports up 12% YoY — Flanders leads growth",
  "⚓ Rotterdam port congestion at 3-week high following container backlog",
  "🏛️ EU–Turkey customs negotiations stall for third consecutive month",
  "🌿 Slovenian hop harvest forecast 8% below average due to late frosts",
  "🚢 Suez Canal transit fees raised 22% effective next quarter",
  "🎓 KU Leuven announces record 19,200 student enrollment",
  "💻 Europol warns surge in ransomware targeting EU manufacturing SMEs",
  "🦁 Singapore MAS warns of trade finance tightening across ASEAN",
  "🏮 Japanese premium spirits imports up 34% — Belgian craft well positioned",
  "🗽 NYC hospitality sector rebounds; craft imports at record volumes",
  "🌀 National Hurricane Center tracking tropical development near Philippines",
];

/* ═══════════════════════════════════════════════════════════════════
   § 7  GAME LOG  — single source of truth fed into ALL analytics
═══════════════════════════════════════════════════════════════════ */
function createWeekEntry({ week, cashBefore, cashAfter, z, revenue, opex, orderCost, holdingCost, crisisCost, randCost, event, lever }) {
  return { week, cashBefore, cashAfter, z, revenue, opex, orderCost, holdingCost, crisisCost: crisisCost||0, randCost: randCost||0, event: event||null, lever: lever||null, net: cashAfter-cashBefore };
}

/* ═══════════════════════════════════════════════════════════════════
   § 8  EXPANDABLE CHART MODAL
═══════════════════════════════════════════════════════════════════ */
function ExpandedChartModal({ simResults, activeStratId, setActiveStratId, eventMarkers, onClose, budget }) {
  const [hovStrat, setHovStrat] = useState(null);
  const [selectedMarker, setSelectedMarker] = useState(null);

  const W=800, H=340, p={t:16,r:20,b:36,l:64};
  const iW=W-p.l-p.r, iH=H-p.t-p.b;

  if (!simResults) return null;
  const firstResult = Object.values(simResults)[0];
  if (!firstResult) return null;
  const weeks = firstResult.bandData.length;

  const allVals = Object.values(simResults).flatMap(r=>r.bandData.flatMap(d=>[d.p5,d.p95]));
  const minY=Math.min(...allVals,0), maxY=Math.max(...allVals,budget*1.15);
  const scX = i => (i/(weeks-1))*iW;
  const scY = v => iH - cl((v-minY)/(maxY-minY),0,1)*iH;
  const poly = (data,lo,hi) => [...data.map((d,i)=>`${scX(i)},${scY(d[hi])}`), ...data.slice().reverse().map((d,i)=>`${scX(weeks-1-i)},${scY(d[lo])}`)].join(" ");
  const line = (data,k) => data.map((d,i)=>`${i===0?"M":"L"}${scX(i)},${scY(d[k])}`).join(" ");

  return (
    <div style={{position:"fixed",inset:0,zIndex:800,background:"rgba(2,4,8,0.94)",backdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",padding:20}} onClick={onClose}>
      <div style={{background:C.surface,border:`1px solid ${C.borderHi}`,borderRadius:16,padding:24,maxWidth:960,width:"100%",animation:"fadeIn 0.25s ease"}} onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <div>
            <div style={{fontFamily:F.display,fontSize:22,color:C.textBright,letterSpacing:2}}>STRATEGY COMPARISON — EXPANDED VIEW</div>
            <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginTop:2}}>120 MONTE CARLO RUNS · CLICK EVENT MARKERS TO INSPECT · CLICK STRATEGY TO ISOLATE</div>
          </div>
          <button onClick={onClose} style={{background:C.panel,border:`1px solid ${C.border}`,color:C.textDim,padding:"7px 16px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>✕ CLOSE</button>
        </div>

        {/* Strategy toggle pills */}
        <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}}>
          {Object.entries(simResults).map(([sid,r])=>{
            const s=STRATEGIES[sid]; if(!s) return null;
            const active = !activeStratId || activeStratId===sid;
            return (
              <button key={sid} onClick={()=>setActiveStratId(activeStratId===sid?null:sid)}
                style={{background:active?`${s.color}22`:C.panel2,border:`1.5px solid ${active?s.color:C.border}`,borderRadius:20,padding:"5px 14px",cursor:"pointer",display:"flex",gap:6,alignItems:"center",transition:"all 0.15s"}}>
                <div style={{width:12,height:3,background:s.color,borderRadius:1}}/>
                <span style={{fontSize:10,fontFamily:F.mono,color:active?s.color:C.textDim,fontWeight:active?700:400}}>{s.label}</span>
                <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>{(r.pBankrupt*100).toFixed(0)}% risk</span>
              </button>
            );
          })}
        </div>

        {/* Main chart */}
        <div style={{background:C.panel,borderRadius:10,padding:"12px 6px",marginBottom:14}}>
          <svg width={W} height={H} style={{display:"block",maxWidth:"100%"}}>
            <defs>
              {Object.values(STRATEGIES).map(s=>(
                <linearGradient key={s.id} id={`lg-exp-${s.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.4"/>
                  <stop offset="100%" stopColor={s.color} stopOpacity="1"/>
                </linearGradient>
              ))}
            </defs>
            <g transform={`translate(${p.l},${p.t})`}>
              {/* Grid */}
              {[0,budget*0.25,budget*0.5,budget*0.75,budget].map((v,i)=>(
                <g key={i}>
                  <line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.6}/>
                  <text x={-5} y={scY(v)+4} textAnchor="end" fill={C.textDim} fontSize={9} fontFamily={F.mono}>{fmt$(v)}</text>
                </g>
              ))}
              <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1.2} strokeDasharray="5,3" opacity={0.65}/>
              <text x={iW+3} y={scY(0)+4} fill={C.red} fontSize={8} fontFamily={F.mono}>$0</text>

              {/* Strategy bands */}
              {Object.entries(simResults).map(([sid,r])=>{
                const s=STRATEGIES[sid]; if(!s) return null;
                const isActive = !activeStratId || activeStratId===sid;
                const opacity = isActive?1:0.08;
                return (
                  <g key={sid} style={{transition:"opacity 0.2s",cursor:"pointer"}} opacity={opacity}
                    onMouseEnter={()=>setHovStrat(sid)} onMouseLeave={()=>setHovStrat(null)}
                    onClick={()=>setActiveStratId(activeStratId===sid?null:sid)}>
                    <polygon points={poly(r.bandData,"p5","p95")} fill={s.color} fillOpacity={0.05}/>
                    <polygon points={poly(r.bandData,"p25","p75")} fill={s.color} fillOpacity={0.12}/>
                    <path d={line(r.bandData,"p50")} fill="none" stroke={s.color} strokeWidth={isActive?2.5:1.2} strokeLinejoin="round"/>
                    {/* Ghost individual paths when isolated */}
                    {activeStratId===sid && r.samplePaths.slice(0,12).map((p2,i)=>(
                      <path key={i} d={p2.cashPath.map((v,j)=>`${j===0?"M":"L"}${scX(j)},${scY(v)}`).join(" ")} fill="none" stroke={s.color} strokeWidth={0.4} opacity={0.18}/>
                    ))}
                    {/* End label */}
                    {isActive && <text x={iW+3} y={scY(r.bandData[r.bandData.length-1]?.p50||0)+4} fill={s.color} fontSize={9} fontFamily={F.mono}>{s.icon}</text>}
                  </g>
                );
              })}

              {/* Event markers */}
              {(eventMarkers||[]).map((ev,i)=>{
                const x=scX(ev.week); const isSelected=selectedMarker?.id===ev.id;
                return (
                  <g key={ev.id} style={{cursor:"pointer"}} onClick={e=>{e.stopPropagation();setSelectedMarker(isSelected?null:ev);}}>
                    <line x1={x} y1={0} x2={x} y2={iH} stroke={ev.color||C.amber} strokeWidth={1} strokeDasharray="3,2" opacity={0.6}/>
                    <circle cx={x} cy={-8} r={8} fill={isSelected?(ev.color||C.amber):C.panel2} stroke={ev.color||C.amber} strokeWidth={1.5}/>
                    <text x={x} y={-4} textAnchor="middle" fontSize={9} dominantBaseline="middle">{ev.icon||"⚡"}</text>
                  </g>
                );
              })}

              {/* X axis */}
              {Array.from({length:weeks},(_,i)=>i%4===0&&(
                <text key={i} x={scX(i)} y={iH+24} textAnchor="middle" fill={C.textDim} fontSize={9} fontFamily={F.mono}>W{i}</text>
              ))}
            </g>
          </svg>
        </div>

        {/* Selected event tooltip */}
        {selectedMarker && (
          <div style={{background:`${selectedMarker.color||C.amber}14`,border:`1px solid ${selectedMarker.color||C.amber}44`,borderRadius:9,padding:"10px 14px",marginBottom:14,animation:"fadeIn 0.2s ease"}}>
            <div style={{display:"flex",gap:10,alignItems:"flex-start",justifyContent:"space-between"}}>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                <span style={{fontSize:22}}>{selectedMarker.icon}</span>
                <div>
                  <div style={{fontFamily:F.mono,fontSize:13,fontWeight:700,color:C.textBright}}>{selectedMarker.title}</div>
                  <div style={{fontSize:10,fontFamily:F.mono,color:selectedMarker.color||C.amber}}>Week {selectedMarker.week} · {selectedMarker.type?.toUpperCase()}</div>
                </div>
              </div>
              {selectedMarker.choice && (
                <div style={{textAlign:"right"}}>
                  <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim}}>Decision taken</div>
                  <div style={{fontSize:12,fontFamily:F.mono,color:selectedMarker.choice.zDelta>=0?C.green:C.red,fontWeight:700}}>{selectedMarker.choice.icon} {selectedMarker.choice.label}</div>
                  <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim}}>Cost: {fmt$(selectedMarker.choice.cost||0)} · ζ {selectedMarker.choice.zDelta>=0?"+":""}{selectedMarker.choice.zDelta?.toFixed(2)}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stats row */}
        <div style={{display:"grid",gridTemplateColumns:`repeat(${Math.min(Object.keys(simResults).length,4)},1fr)`,gap:10}}>
          {Object.entries(simResults).map(([sid,r])=>{
            const s=STRATEGIES[sid]; if(!s) return null;
            const isActive=!activeStratId||activeStratId===sid;
            return (
              <div key={sid} style={{background:isActive?`${s.color}10`:C.panel2,border:`1px solid ${isActive?s.color:C.border}`,borderRadius:8,padding:"10px 12px",opacity:isActive?1:0.4,transition:"all 0.2s"}}>
                <div style={{fontFamily:F.mono,fontSize:11,color:s.color,fontWeight:700,marginBottom:6}}>{s.icon} {s.label}</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}>
                  {[{l:"Bankrupt",v:`${(r.pBankrupt*100).toFixed(0)}%`,c:r.pBankrupt>0.3?C.red:r.pBankrupt>0.15?C.amber:C.green},
                    {l:"Median",v:fmt$(r.median),c:C.teal},
                    {l:"VaR 5%",v:fmt$(r.var95),c:C.amber},
                    {l:"Stockouts",v:r.avgStockouts.toFixed(1),c:r.avgStockouts>3?C.red:C.green}].map(x=>(
                    <div key={x.l}>
                      <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.l}</div>
                      <div style={{fontSize:12,fontFamily:F.mono,color:x.c,fontWeight:700}}>{x.v}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   § 9  STRATEGY SIMULATOR POPUP  (receives live game state)
═══════════════════════════════════════════════════════════════════ */
function StrategySimPopup({ gameState, onClose, onStrategyChange, onLever, usedLevers }) {
  const { cash, z, week, role, disruptionWeeks, gameLog, currentStrategy, exportRoutes } = gameState;
  const [selected, setSelected] = useState(["conservative","balanced","aggressive"]);
  const [customRate, setCustomRate] = useState(115);
  const [customStock, setCustomStock] = useState(14);
  const [simResults, setSimResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [tab, setTab] = useState("fanChart");
  const [expandedChart, setExpandedChart] = useState(false);
  const [activeStratId, setActiveStratId] = useState(null);

  const eventMarkers = useMemo(()=>(gameLog?.decisions||[]).map(d=>({...d,week:d.week,icon:CRISES[d.crisisId]?.icon||"⚡",color:CRISES[d.crisisId]?.color||C.amber,type:"crisis",choice:d.choice})),[gameLog]);

  const handleRun = () => {
    setRunning(true); setProgress(0); setSimResults(null);
    const remainingWeeks = (role?.weeks||16) - week;
    const results = {};
    const ids = [...selected];
    let i=0;
    const tick = () => {
      if (i>=ids.length){ setSimResults(results); setRunning(false); setProgress(100); return; }
      const sid=ids[i];
      const s = sid==="custom" ? {...STRATEGIES.custom,orderRate:customRate,safetyStock:customStock/100} : STRATEGIES[sid];
      results[sid] = runMC({ strategy:s, budget:cash, z0:z, weeks:remainingWeeks, runs:120, disruptionWeeks });
      setProgress(Math.round(((i+1)/ids.length)*100));
      i++; setTimeout(tick, 100);
    };
    setTimeout(tick,80);
  };

  const W=520, H=200, p={t:12,r:12,b:28,l:56};
  const iW=W-p.l-p.r, iH=H-p.t-p.b;

  const renderFan = () => {
    if (!simResults) return null;
    const allVals=Object.values(simResults).flatMap(r=>r.bandData.flatMap(d=>[d.p5,d.p95]));
    const minY=Math.min(...allVals,0), maxY=Math.max(...allVals,cash*1.15);
    const wks=Object.values(simResults)[0].bandData.length;
    const scX=i=>(i/(wks-1))*iW, scY=v=>iH-cl((v-minY)/(maxY-minY),0,1)*iH;
    const poly=(data,lo,hi)=>[...data.map((d,i)=>`${scX(i)},${scY(d[hi])}`), ...data.slice().reverse().map((d,i)=>`${scX(wks-1-i)},${scY(d[lo])}`)].join(" ");
    const line=(data,k)=>data.map((d,i)=>`${i===0?"M":"L"}${scX(i)},${scY(d[k])}`).join(" ");
    return (
      <div style={{position:"relative",cursor:"pointer"}} onClick={()=>setExpandedChart(true)} title="Click to expand">
        <div style={{position:"absolute",top:6,right:6,background:C.panel2,border:`1px solid ${C.border}`,borderRadius:5,padding:"3px 8px",fontSize:9,fontFamily:F.mono,color:C.textDim,zIndex:2}}>⤢ expand</div>
        <svg width={W} height={H} style={{display:"block",maxWidth:"100%"}}>
          <g transform={`translate(${p.l},${p.t})`}>
            {[0,cash*0.5,cash].map((v,i)=>(<g key={i}><line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.5}/><text x={-4} y={scY(v)+4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>{fmt$(v)}</text></g>))}
            <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.6}/>
            {Object.entries(simResults).map(([sid,r])=>{
              const s=STRATEGIES[sid]; if(!s) return null;
              const isActive=!activeStratId||activeStratId===sid;
              return (
                <g key={sid} opacity={isActive?1:0.15} style={{transition:"opacity 0.2s",cursor:"pointer"}} onClick={e=>{e.stopPropagation();setActiveStratId(activeStratId===sid?null:sid);}}>
                  <polygon points={poly(r.bandData,"p25","p75")} fill={s.color} fillOpacity={0.12}/>
                  <path d={line(r.bandData,"p50")} fill="none" stroke={s.color} strokeWidth={isActive?2.2:1} strokeLinejoin="round"/>
                </g>
              );
            })}
            {eventMarkers.map(ev=>{
              const x=scX(Math.min(ev.week, wks-1));
              return (<g key={ev.id}><line x1={x} y1={0} x2={x} y2={iH} stroke={ev.color||C.amber} strokeWidth={0.8} strokeDasharray="3,2" opacity={0.5}/><text x={x} y={-4} textAnchor="middle" fontSize={9}>{ev.icon}</text></g>);
            })}
            {Array.from({length:wks},(_,i)=>i%4===0&&<text key={i} x={scX(i)} y={iH+20} textAnchor="middle" fill={C.textDim} fontSize={8} fontFamily={F.mono}>+{i}w</text>)}
          </g>
        </svg>
      </div>
    );
  };

  return (
    <div style={{position:"fixed",inset:0,zIndex:400,background:"rgba(2,4,8,0.88)",backdropFilter:"blur(5px)",display:"flex",alignItems:"center",justifyContent:"center",padding:14}}>
      {expandedChart && <ExpandedChartModal simResults={simResults} activeStratId={activeStratId} setActiveStratId={setActiveStratId} eventMarkers={eventMarkers} onClose={()=>setExpandedChart(false)} budget={cash}/>}
      <div style={{background:C.surface,border:`1px solid ${C.borderHi}`,borderRadius:16,width:"100%",maxWidth:980,maxHeight:"90vh",overflowY:"auto",display:"flex",flexDirection:"column"}}>
        <div style={{padding:"14px 20px",borderBottom:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0,background:`linear-gradient(135deg,${C.panel},${C.surface})`}}>
          <div>
            <div style={{fontFamily:F.display,fontSize:20,fontWeight:700,color:C.textBright,letterSpacing:2}}>🎛️ STRATEGY SIMULATION ENGINE</div>
            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,marginTop:2,letterSpacing:1.5}}>LIVE GAME STATE · Week {week}/{role?.weeks} · Cash {fmt$(cash)} · ζ {z.toFixed(2)} · {(role?.weeks-week)} weeks remaining</div>
          </div>
          <button onClick={onClose} style={{background:C.panel,border:`1px solid ${C.border}`,color:C.textDim,padding:"7px 16px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>✕ CLOSE</button>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"260px 1fr",flex:1,overflow:"hidden"}}>
          {/* Left: config */}
          <div style={{borderRight:`1px solid ${C.border}`,padding:"14px 13px",overflowY:"auto",display:"flex",flexDirection:"column",gap:9}}>
            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:2}}>CONFIGURE STRATEGIES</div>
            {Object.values(STRATEGIES).map(s=>{
              const active=selected.includes(s.id);
              const isCurrent=currentStrategy===s.id;
              return (
                <div key={s.id} onClick={()=>setSelected(prev=>prev.includes(s.id)?prev.filter(x=>x!==s.id):[...prev,s.id])}
                  style={{background:active?`${s.color}12`:C.panel,border:`1.5px solid ${active?s.color:C.border}`,borderRadius:9,padding:"10px 12px",cursor:"pointer",transition:"all 0.14s"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:s.id==="custom"&&active?8:0}}>
                    <div style={{display:"flex",gap:7,alignItems:"center"}}>
                      <span style={{fontSize:17}}>{s.icon}</span>
                      <div>
                        <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:active?s.color:C.textDim}}>{s.label}</div>
                        {isCurrent&&<div style={{fontSize:8,fontFamily:F.mono,color:C.green,letterSpacing:1}}>● CURRENT</div>}
                      </div>
                    </div>
                    <div style={{width:16,height:16,borderRadius:3,background:active?s.color:C.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,color:"#fff"}}>{active?"✓":""}</div>
                  </div>
                  {s.id==="custom"&&active&&(
                    <div onClick={e=>e.stopPropagation()} style={{display:"flex",flexDirection:"column",gap:7}}>
                      <div>
                        <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginBottom:3}}>ORDER RATE: <span style={{color:s.color}}>{customRate}/wk</span></div>
                        <input type="range" min={80} max={200} value={customRate} onChange={e=>setCustomRate(+e.target.value)} style={{width:"100%",accentColor:s.color}}/>
                      </div>
                      <div>
                        <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginBottom:3}}>SAFETY STOCK: <span style={{color:s.color}}>{customStock}%</span></div>
                        <input type="range" min={5} max={40} value={customStock} onChange={e=>setCustomStock(+e.target.value)} style={{width:"100%",accentColor:s.color}}/>
                      </div>
                    </div>
                  )}
                  {s.id!=="custom"&&(
                    <div style={{display:"flex",gap:5,marginTop:5}}>
                      <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim,background:C.panel2,padding:"1px 5px",borderRadius:3}}>{s.orderRate}/wk</span>
                      <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim,background:C.panel2,padding:"1px 5px",borderRadius:3}}>{(s.safetyStock*100).toFixed(0)}% buf</span>
                    </div>
                  )}
                </div>
              );
            })}

            <button onClick={handleRun} disabled={running||selected.length===0}
              style={{marginTop:4,background:running?C.panel:C.blueD,color:running?C.textDim:"#fff",border:`1px solid ${running?C.border:C.blue}`,padding:"10px",borderRadius:8,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:running?"not-allowed":"pointer",transition:"all 0.2s",letterSpacing:1}}>
              {running?`SIMULATING… ${progress}%`:"▶ RUN SIMULATION"}
            </button>
            {running&&<div style={{height:3,background:C.border,borderRadius:2}}><div style={{height:"100%",width:`${progress}%`,background:`linear-gradient(90deg,${C.blue},${C.teal})`,borderRadius:2,transition:"width 0.1s"}}/></div>}

            {/* Change policy */}
            {simResults&&(
              <div style={{marginTop:4}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:6}}>SWITCH POLICY</div>
                {Object.values(STRATEGIES).filter(s=>s.id!==currentStrategy).map(s=>(
                  <button key={s.id} onClick={()=>{onStrategyChange(s.id,1500);onClose();}}
                    style={{width:"100%",background:C.panel,border:`1px solid ${C.border}`,borderRadius:7,padding:"7px 10px",cursor:"pointer",textAlign:"left",display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                    <span style={{fontSize:11,fontFamily:F.mono,color:s.color}}>{s.icon} {s.label}</span>
                    <span style={{fontSize:9,color:C.textDim}}>→ $1.5k transition</span>
                  </button>
                ))}
              </div>
            )}

            {/* Emergency Levers */}
            <div style={{marginTop:4}}>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.orange,letterSpacing:1.5,marginBottom:6}}>🚨 EMERGENCY LEVERS</div>
              {EMERGENCY_LEVERS.slice(0,4).map(lev=>{
                const used=usedLevers.includes(lev.id)&&lev.oneTime;
                return (
                  <div key={lev.id} style={{background:used?C.panel:C.panel2,border:`1px solid ${used?C.border:C.borderHi}`,borderRadius:7,padding:"7px 9px",marginBottom:4,opacity:used?0.4:1}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:3}}>
                      <span style={{fontSize:10,fontFamily:F.mono,color:C.textBright}}>{lev.icon} {lev.label}</span>
                      {lev.oneTime&&<span style={{fontSize:7,fontFamily:F.mono,color:C.orange,background:C.orangeFaint,padding:"1px 4px",borderRadius:2}}>1×</span>}
                    </div>
                    <div style={{display:"flex",gap:5,marginBottom:4}}>
                      <span style={{fontSize:9,fontFamily:F.mono,color:lev.cost<0?C.green:C.red}}>{lev.cost<0?`+${fmt$(Math.abs(lev.cost))}`:`−${fmt$(lev.cost)}`}</span>
                      <span style={{fontSize:9,fontFamily:F.mono,color:lev.zDelta>=0?C.green:C.red}}>ζ {lev.zDelta>=0?"+":""}{lev.zDelta.toFixed(2)}</span>
                    </div>
                    <button disabled={used} onClick={()=>{onLever(lev);}}
                      style={{width:"100%",background:used?C.border:C.blueD,color:used?C.textDim:"#fff",border:"none",padding:"5px",borderRadius:5,fontFamily:F.mono,fontSize:9,cursor:used?"not-allowed":"pointer"}}>
                      {used?"✓ Used":"⚡ Pull Lever"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: charts */}
          <div style={{padding:"14px 16px",overflowY:"auto"}}>
            {!simResults&&!running&&(
              <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"100%",gap:10,opacity:0.5}}>
                <div style={{fontSize:44}}>📊</div>
                <div style={{fontFamily:F.mono,fontSize:11,color:C.textDim,textAlign:"center"}}>Configure strategies and click Run<br/>to generate comparative simulations</div>
              </div>
            )}
            {running&&(
              <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"100%",gap:14}}>
                <div style={{fontFamily:F.display,fontSize:24,color:C.blue,letterSpacing:2}}>SIMULATING {progress}%</div>
                <div style={{fontFamily:F.mono,fontSize:10,color:C.textDim}}>120 runs per strategy · using live game state</div>
                <div style={{width:280,height:4,background:C.border,borderRadius:2}}><div style={{height:"100%",width:`${progress}%`,background:`linear-gradient(90deg,${C.blue},${C.teal})`,borderRadius:2,transition:"width 0.15s"}}/></div>
              </div>
            )}
            {simResults&&(
              <div>
                {/* Tab bar */}
                <div style={{display:"flex",gap:2,marginBottom:14,background:C.panel,borderRadius:7,padding:3}}>
                  {[["fanChart","📈 Fan Chart"],["bars","📊 Bars"],["table","📋 Table"]].map(([id,l])=>(
                    <button key={id} onClick={()=>setTab(id)} style={{flex:1,padding:"7px",background:tab===id?C.panel2:"transparent",border:`1px solid ${tab===id?C.borderHi:"transparent"}`,borderRadius:5,color:tab===id?C.textBright:C.textDim,fontFamily:F.mono,fontSize:10,cursor:"pointer",transition:"all 0.14s"}}>{l}</button>
                  ))}
                </div>

                {tab==="fanChart"&&(
                  <div>
                    <div style={{background:C.panel,borderRadius:9,padding:"10px 8px",marginBottom:10}}>
                      <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:6}}>CASH TRAJECTORY — CLICK TO EXPAND · CLICK STRATEGY TO ISOLATE · EVENT MARKERS SHOW REAL DECISIONS</div>
                      {renderFan()}
                    </div>
                    {/* Legend */}
                    <div style={{display:"flex",gap:10,flexWrap:"wrap",marginBottom:10}}>
                      {Object.keys(simResults).map(sid=>{const s=STRATEGIES[sid];if(!s)return null;return(
                        <div key={sid} style={{display:"flex",gap:5,alignItems:"center",cursor:"pointer"}} onClick={()=>setActiveStratId(activeStratId===sid?null:sid)}>
                          <div style={{width:20,height:2.5,background:s.color,borderRadius:1}}/>
                          <span style={{fontSize:9,fontFamily:F.mono,color:s.color}}>{s.label}</span>
                        </div>
                      );})}
                    </div>
                    {/* Insight */}
                    <div style={{background:`${C.teal}0C`,border:`1px solid ${C.teal}30`,borderRadius:8,padding:"10px 13px"}}>
                      <div style={{fontSize:9,fontFamily:F.mono,color:C.teal,letterSpacing:1,marginBottom:5}}>▸ LIVE INSIGHT — Week {week}, Cash {fmt$(cash)}</div>
                      <div style={{fontSize:11,fontFamily:F.ui,color:C.text,lineHeight:1.7}}>
                        {simResults.conservative&&simResults.aggressive&&`Conservative shows ${((1-simResults.conservative.pBankrupt)*100).toFixed(0)}% survival vs ${((1-simResults.aggressive.pBankrupt)*100).toFixed(0)}% for Aggressive over the remaining ${role?.weeks-week} weeks from your current position. `}
                        {cash<(role?.budget||90000)*0.4?"⚠ Cash is critically low — lean strategies carry elevated bankruptcy risk this late in the simulation.":"Cash buffer is adequate — consider Balanced or Aggressive to maximise end-game revenue."}
                      </div>
                    </div>
                  </div>
                )}

                {tab==="bars"&&(
                  <div style={{display:"flex",flexDirection:"column",gap:9}}>
                    {[{key:"pBankrupt",label:"💀 Bankruptcy Risk",fmt:v=>`${(v*100).toFixed(1)}%`,better:"min"},{key:"median",label:"💰 Median End Cash",fmt:v=>fmt$(v),better:"max"},{key:"var95",label:"📉 VaR 5th %tile",fmt:v=>fmt$(v),better:"max"},{key:"avgStockouts",label:"🚫 Avg Stockouts",fmt:v=>v.toFixed(1),better:"min"},{key:"avgCost",label:"💸 Avg Total Cost",fmt:v=>fmt$(v),better:"min"},{key:"avgRevenue",label:"📈 Avg Revenue",fmt:v=>fmt$(v),better:"max"}].map(row=>{
                      const vals=Object.entries(simResults).map(([sid,r])=>({sid,v:r[row.key]}));
                      const best=row.better==="min"?Math.min(...vals.map(x=>x.v)):Math.max(...vals.map(x=>x.v));
                      const maxV=Math.max(...vals.map(x=>Math.abs(x.v)));
                      return (
                        <div key={row.key} style={{background:C.panel2,borderRadius:8,padding:"9px 13px"}}>
                          <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.2,marginBottom:7}}>{row.label}</div>
                          {vals.map(({sid,v})=>{const s=STRATEGIES[sid];if(!s)return null;const isBest=Math.abs(v-best)<0.001;const pct=maxV?Math.abs(v)/maxV:0.5;const barPct=row.better==="min"?1-pct:pct;return(
                            <div key={sid} style={{display:"flex",alignItems:"center",gap:9,marginBottom:4}}>
                              <div style={{width:78,fontSize:9,fontFamily:F.mono,color:s.color,flexShrink:0}}>{s.icon} {s.label}</div>
                              <div style={{flex:1,height:12,background:C.border,borderRadius:2,overflow:"hidden"}}><div style={{height:"100%",width:`${barPct*100}%`,background:s.color,borderRadius:2,opacity:0.85,transition:"width 0.5s ease"}}/></div>
                              <div style={{width:60,textAlign:"right",fontSize:10,fontFamily:F.mono,color:isBest?s.color:C.text,fontWeight:isBest?700:400}}>{row.fmt(v)}{isBest?" ★":""}</div>
                            </div>
                          );})}
                        </div>
                      );
                    })}
                  </div>
                )}

                {tab==="table"&&(
                  <div style={{background:C.panel,borderRadius:9,overflow:"hidden"}}>
                    <table style={{width:"100%",borderCollapse:"collapse",fontFamily:F.mono,fontSize:10}}>
                      <thead><tr style={{background:C.panel2}}>
                        <th style={{padding:"8px 12px",textAlign:"left",color:C.textDim,fontSize:9,letterSpacing:1,borderBottom:`1px solid ${C.border}`}}>METRIC</th>
                        {Object.keys(simResults).map(sid=>{const s=STRATEGIES[sid];if(!s)return null;return<th key={sid} style={{padding:"8px 12px",textAlign:"center",color:s.color,fontWeight:700,borderBottom:`1px solid ${C.border}`}}>{s.icon} {s.label}</th>;})}
                      </tr></thead>
                      <tbody>
                        {[{l:"Bankrupt Risk",f:r=>`${(r.pBankrupt*100).toFixed(1)}%`,b:"min"},{l:"Median Cash",f:r=>fmt$(r.median),b:"max"},{l:"VaR 5%",f:r=>fmt$(r.var95),b:"max"},{l:"75th %tile",f:r=>fmt$(r.p75),b:"max"},{l:"Avg Cost",f:r=>fmt$(r.avgCost),b:"min"},{l:"Avg Revenue",f:r=>fmt$(r.avgRevenue),b:"max"},{l:"Stockouts",f:r=>r.avgStockouts.toFixed(2),b:"min"},{l:"Final Z̄",f:r=>r.avgFinalZ.toFixed(3),b:"max"}].map(row=>{
                          const vals=Object.entries(simResults).map(([sid,r])=>({sid,v:parseFloat(row.f(r).replace(/[$k%]/g,""))||0,disp:row.f(r)}));
                          const best=row.b==="min"?Math.min(...vals.map(x=>x.v)):Math.max(...vals.map(x=>x.v));
                          return(
                            <tr key={row.l} style={{borderTop:`1px solid ${C.border}`}}>
                              <td style={{padding:"7px 12px",color:C.textDim,fontSize:9}}>{row.l}</td>
                              {vals.map(({sid,v,disp})=>{const s=STRATEGIES[sid];if(!s)return null;const isBest=Math.abs(v-best)<0.01;return<td key={sid} style={{padding:"7px 12px",textAlign:"center",color:isBest?s.color:C.text,fontWeight:isBest?700:400,background:isBest?`${s.color}0A`:"transparent"}}>{disp}{isBest?" ★":""}</td>;})}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   § 10  EVENT CHOICE ANALYSIS  (uses real event + live state)
═══════════════════════════════════════════════════════════════════ */
function EventChoiceAnalysis({ event, cash, z, roleWeeks, currentWeek, onClose }) {
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [selOpt, setSelOpt] = useState(null);

  useEffect(()=>{
    setRunning(true);
    const remaining = roleWeeks - currentWeek;
    const res={};
    const run = async () => {
      for (const opt of event.options) {
        const adjCash=cl(cash-(opt.cost>0?opt.cost:0),1000,999999);
        const adjZ=cl(z+opt.zDelta,0.3,4.0);
        res[opt.id]=runMC({strategy:STRATEGIES.balanced,budget:adjCash,z0:adjZ,weeks:remaining,runs:100,disruptionWeeks:[]});
        res[opt.id].cost=opt.cost; res[opt.id].zDelta=opt.zDelta; res[opt.id].optLabel=opt.label;
      }
      setResults(res); setRunning(false);
    };
    setTimeout(run,300);
  },[event.id]);

  const OPT_COLORS=[C.green,C.amber,C.red,C.blue,C.purple];
  const W=480, H=170, p={t:10,r:10,b:24,l:50};
  const iW=W-p.l-p.r, iH=H-p.t-p.b;

  const renderFan=()=>{
    if(!results)return null;
    const wks=Object.values(results)[0].bandData.length;
    const allVals=Object.values(results).flatMap(r=>r.bandData.flatMap(d=>[d.p5,d.p95]));
    const minY=Math.min(...allVals,0), maxY=Math.max(...allVals,cash*1.2);
    const scX=i=>(i/(wks-1))*iW, scY=v=>iH-cl((v-minY)/(maxY-minY),0,1)*iH;
    const line=(data,k)=>data.slice(0,wks).map((d,i)=>`${i===0?"M":"L"}${scX(i)},${scY(d[k])}`).join(" ");
    return(
      <svg width={W} height={H} style={{display:"block",maxWidth:"100%"}}>
        <g transform={`translate(${p.l},${p.t})`}>
          {[0,cash*0.5,cash].map((v,i)=>(<g key={i}><line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.5}/><text x={-4} y={scY(v)+4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>{fmt$(v)}</text></g>))}
          <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.6}/>
          {event.options.map((opt,idx)=>{
            const r=results[opt.id]; if(!r)return null;
            const col=OPT_COLORS[idx%OPT_COLORS.length];
            const isS=selOpt===opt.id;
            return(<g key={opt.id} style={{cursor:"pointer",transition:"opacity 0.2s"}} opacity={selOpt&&!isS?0.15:1} onClick={()=>setSelOpt(selOpt===opt.id?null:opt.id)}>
              <polygon points={[...r.bandData.slice(0,wks).map((d,i)=>`${scX(i)},${scY(d.p25)}`), ...r.bandData.slice(0,wks).slice().reverse().map((d,i)=>`${scX(wks-1-i)},${scY(d.p75)}`)].join(" ")} fill={col} fillOpacity={0.09}/>
              <path d={line(r.bandData,"p50")} fill="none" stroke={col} strokeWidth={isS?2.8:1.8} strokeLinejoin="round"/>
              <text x={scX(wks-1)+4} y={scY(r.bandData[wks-1]?.p50||0)+4} fill={col} fontSize={9} fontFamily={F.mono}>{opt.icon}</text>
            </g>);
          })}
          {Array.from({length:wks},(_,i)=>i%3===0&&<text key={i} x={scX(i)} y={iH+18} textAnchor="middle" fill={C.textDim} fontSize={8} fontFamily={F.mono}>+{i}w</text>)}
        </g>
      </svg>
    );
  };

  return(
    <div style={{position:"fixed",inset:0,zIndex:500,background:"rgba(2,4,8,0.9)",backdropFilter:"blur(5px)",display:"flex",alignItems:"center",justifyContent:"center",padding:14}}>
      <div style={{background:C.surface,border:`2px solid ${event.color}`,borderRadius:14,width:"100%",maxWidth:820,maxHeight:"88vh",overflowY:"auto"}}>
        <div style={{background:`linear-gradient(135deg,${event.color}18,transparent)`,borderBottom:`1px solid ${event.color}44`,padding:"13px 18px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div>
            <div style={{fontFamily:F.display,fontSize:19,color:C.textBright,letterSpacing:1.5}}>{event.icon} {event.title.toUpperCase()} — CHOICE ANALYSIS</div>
            <div style={{fontSize:9,fontFamily:F.mono,color:event.color,letterSpacing:1,marginTop:2}}>100 RUNS PER OPTION · FROM CURRENT STATE: Cash {fmt$(cash)} · ζ {z.toFixed(2)} · {roleWeeks-currentWeek}wk remaining</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"6px 14px",borderRadius:6,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>✕</button>
        </div>
        <div style={{padding:"14px 18px"}}>
          {running?(
            <div style={{textAlign:"center",padding:"36px 0"}}>
              <div style={{fontFamily:F.mono,color:C.textDim,marginBottom:8}}>Simulating {event.options.length} decision paths from current state…</div>
              <div style={{height:3,background:C.border,borderRadius:2,maxWidth:280,margin:"0 auto"}}><div style={{height:"100%",width:"60%",background:C.blue,borderRadius:2,animation:"pulse 1s infinite"}}/></div>
            </div>
          ):(
            <>
              <div style={{background:C.panel,borderRadius:9,padding:"10px 8px",marginBottom:12}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:6}}>CASH OUTLOOK BY DECISION — click a path to isolate</div>
                <div style={{display:"flex",gap:8,marginBottom:8,flexWrap:"wrap"}}>
                  {event.options.map((opt,idx)=>{const col=OPT_COLORS[idx%OPT_COLORS.length];return(
                    <div key={opt.id} style={{display:"flex",gap:4,alignItems:"center",cursor:"pointer",opacity:selOpt&&selOpt!==opt.id?0.4:1,transition:"opacity 0.2s"}} onClick={()=>setSelOpt(selOpt===opt.id?null:opt.id)}>
                      <div style={{width:16,height:2.5,background:col,borderRadius:1}}/><span style={{fontSize:9,fontFamily:F.mono,color:col}}>{opt.icon} {opt.label}</span>
                    </div>
                  );})}
                </div>
                {renderFan()}
              </div>

              <div style={{display:"grid",gridTemplateColumns:`repeat(${event.options.length},1fr)`,gap:8,marginBottom:12}}>
                {event.options.map((opt,idx)=>{
                  const col=OPT_COLORS[idx%OPT_COLORS.length];
                  const r=results?.[opt.id];
                  return(
                    <div key={opt.id} style={{background:C.panel2,border:`1.5px solid ${col}44`,borderRadius:9,padding:"10px 12px"}}>
                      <div style={{fontSize:18,marginBottom:4}}>{opt.icon}</div>
                      <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:col,marginBottom:7}}>{opt.label}</div>
                      {r&&[
                        {l:"Upfront Cost",v:opt.cost===0?"Free":opt.cost<0?`+${fmt$(Math.abs(opt.cost))}`:  `-${fmt$(opt.cost)}`,c:opt.cost>0?C.red:opt.cost<0?C.green:C.textDim},
                        {l:"Z-Score Δ",  v:`${opt.zDelta>=0?"+":""}${opt.zDelta.toFixed(2)}`,c:opt.zDelta>=0?C.green:C.red},
                        {l:"Bankrupt Risk",v:`${(r.pBankrupt*100).toFixed(0)}%`,c:r.pBankrupt>0.3?C.red:r.pBankrupt>0.15?C.amber:C.green},
                        {l:`Median +${roleWeeks-currentWeek}w`,v:fmt$(r.median),c:C.teal},
                        {l:"VaR 5%",     v:fmt$(r.var95),c:C.amber},
                      ].map(x=>(<div key={x.l} style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                        <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>{x.l}</span>
                        <span style={{fontSize:10,fontFamily:F.mono,color:x.c,fontWeight:600}}>{x.v}</span>
                      </div>))}
                    </div>
                  );
                })}
              </div>

              {results&&(
                <div style={{background:C.panel,borderRadius:9,padding:"10px 13px"}}>
                  <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:8}}>MEDIAN CASH TRAJECTORY BY CHOICE (per week from now)</div>
                  <div style={{overflowX:"auto"}}>
                    <table style={{borderCollapse:"collapse",fontFamily:F.mono,fontSize:9,width:"100%"}}>
                      <thead><tr>
                        <th style={{padding:"5px 9px",textAlign:"left",color:C.textDim,borderBottom:`1px solid ${C.border}`}}>OPTION</th>
                        {Array.from({length:Math.min(8,Object.values(results)[0].bandData.length-1)},(_,i)=>(
                          <th key={i} style={{padding:"5px 7px",textAlign:"center",color:C.textDim,borderBottom:`1px solid ${C.border}`}}>+{i+1}w</th>
                        ))}
                      </tr></thead>
                      <tbody>
                        {event.options.map((opt,idx)=>{
                          const col=OPT_COLORS[idx%OPT_COLORS.length];
                          const r=results[opt.id];
                          const baseR=Object.values(results)[0];
                          return(
                            <tr key={opt.id}>
                              <td style={{padding:"5px 9px",color:col,fontWeight:600,whiteSpace:"nowrap"}}>{opt.icon} {opt.label}</td>
                              {Array.from({length:Math.min(8,r.bandData.length-1)},(_,i)=>{
                                const v=r.bandData[i+1]?.p50??0;
                                const base=baseR.bandData[i+1]?.p50??v;
                                const diff=v-base;
                                return(<td key={i} style={{padding:"5px 7px",textAlign:"center",color:diff>1500?C.green:diff<-1500?C.red:C.text,background:diff>5000?`${C.green}0A`:diff<-5000?`${C.red}0A`:"transparent"}}>{fmt$(v)}</td>);
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginTop:6}}>Green = above baseline option · Red = below · Median simulated cash from current state</div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   § 11  END-GAME REPORT  (receives complete real game log)
═══════════════════════════════════════════════════════════════════ */
function EndGameReport({ gameLog, role, onClose, onRestart, onMenu }) {
  const [sec, setSec] = useState("overview");
  const { weekLog, decisions, budget, finalCash, finalZ, totalRevenue, totalCost, totalCrisisCost, exportRoutes } = gameLog;
  const weeks = weekLog.length;

  // Derived totals directly from weekLog
  const totals = useMemo(()=>{
    let rev=0,opex=0,order=0,holding=0,crisis=0,rand=0;
    weekLog.forEach(w=>{ rev+=w.revenue; opex+=w.opex; order+=w.orderCost; holding+=w.holdingCost; crisis+=w.crisisCost; rand+=w.randCost||0; });
    return {rev,opex,order,holding,crisis,rand,totalSpend:opex+order+holding+crisis+rand};
  },[weekLog]);

  const cashHistory = useMemo(()=>weekLog.map(w=>w.cashAfter),[weekLog]);
  const zHistory    = useMemo(()=>weekLog.map(w=>w.z),[weekLog]);

  const roi = ((finalCash-budget)/budget*100).toFixed(1);
  const grade = parseFloat(roi)>20&&finalZ>2.5?"A+":parseFloat(roi)>10&&finalZ>1.8?"A":parseFloat(roi)>0&&finalZ>1.4?"B":parseFloat(roi)>-20?"C":"D";
  const gradeColor = {"A+":C.teal,A:C.green,B:C.amber,C:C.orange,D:C.red}[grade];

  const Sparkline=({data,color,w=220,h=40})=>{
    if(!data.length)return null;
    const min=Math.min(...data),max=Math.max(...data),range=max-min||1;
    const pts=data.map((v,i)=>`${(i/(data.length-1))*w},${h-((v-min)/range)*h}`).join(" ");
    return <svg width={w} height={h} style={{display:"block"}}><polyline points={pts} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round"/></svg>;
  };

  /* ── SANKEY ── */
  const SankeyDiagram=()=>{
    const W=660, H=320;
    const nodes=[
      {id:"budget",  label:"Starting Budget", sub:fmt$(budget),          color:C.blue,   val:budget},
      {id:"revenue", label:"Revenue Earned",   sub:fmt$(totals.rev),      color:C.green,  val:totals.rev},
      {id:"opex",    label:"Operations",       sub:fmt$(totals.opex),     color:C.red,    val:totals.opex},
      {id:"orders",  label:"Order Costs",      sub:fmt$(totals.order),    color:C.orange, val:totals.order},
      {id:"holding", label:"Holding Cost",     sub:fmt$(totals.holding),  color:C.amber,  val:totals.holding},
      {id:"crisis",  label:"Crisis Costs",     sub:fmt$(totals.crisis),   color:C.purple, val:totals.crisis},
      {id:"end",     label:"Final Cash",        sub:fmt$(finalCash),       color:finalCash>budget?C.teal:C.red, val:Math.max(finalCash,0)},
    ];
    const leftNodes=[nodes[0],nodes[1]];
    const rightNodes=[nodes[2],nodes[3],nodes[4],nodes[5],nodes[6]];
    const maxVal=Math.max(...nodes.map(n=>n.val));
    const lx=90,rx=W-100,nW=16,gp=6;
    let lY=30;
    const lN=leftNodes.map(n=>{const h=Math.max(14,(n.val/maxVal)*(H-70));const nd={...n,x:lx,y:lY,h};lY+=h+gp;return nd;});
    let rY=30;
    const rN=rightNodes.map(n=>{const h=Math.max(14,(n.val/maxVal)*(H-70));const nd={...n,x:rx-nW,y:rY,h};rY+=h+gp;return nd;});
    const flows=[];
    lN.forEach(ln=>{
      let lOff=0;
      rN.forEach(rn=>{
        const fH=Math.max(1,(ln.val/maxVal)*(rn.val/maxVal)*(H-70)*1.2);
        const rOff=flows.filter(f=>f.rId===rn.id).reduce((s,f)=>s+f.fH,0);
        flows.push({lId:ln.id,rId:rn.id,fH,lColor:ln.color,rColor:rn.color,ly0:ln.y+lOff,ly1:ln.y+lOff+fH,ry0:rn.y+rOff,ry1:rn.y+rOff+fH,val:fH});
        lOff+=fH;
      });
    });
    return(
      <div style={{background:C.panel,borderRadius:10,padding:"14px"}}>
        <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:10}}>CAPITAL FLOW SANKEY — How your {fmt$(budget)} starting budget moved through the simulation</div>
        <svg width={W} height={H} style={{display:"block",maxWidth:"100%"}}>
          <defs>{flows.map((f,i)=><linearGradient key={i} id={`sf${i}`} x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stopColor={f.lColor} stopOpacity="0.45"/><stop offset="100%" stopColor={f.rColor} stopOpacity="0.45"/></linearGradient>)}</defs>
          {flows.map((f,i)=>{const mx=(lx+nW+rx-nW)/2;const d=`M${lx+nW} ${f.ly0} C${mx} ${f.ly0},${mx} ${f.ry0},${rx-nW} ${f.ry0} L${rx-nW} ${f.ry1} C${mx} ${f.ry1},${mx} ${f.ly1},${lx+nW} ${f.ly1} Z`;return<path key={i} d={d} fill={`url(#sf${i})`} opacity={0.75}/>;})}
          {lN.map(n=><g key={n.id}><rect x={n.x} y={n.y} width={nW} height={Math.max(n.h,4)} fill={n.color} rx={3}/>{n.label.split(" ").map((l,i)=><text key={i} x={n.x-6} y={n.y+Math.max(n.h,4)/2+(i-0.5)*11} textAnchor="end" fill={n.color} fontSize={9} fontFamily={F.mono}>{l}</text>)}<text x={n.x-6} y={n.y+Math.max(n.h,4)/2+10} textAnchor="end" fill={n.color} fontSize={8} fontFamily={F.mono} fontWeight={700}>{n.sub}</text></g>)}
          {rN.map(n=><g key={n.id}><rect x={n.x} y={n.y} width={nW} height={Math.max(n.h,4)} fill={n.color} rx={3}/><text x={n.x+nW+6} y={n.y+Math.max(n.h,4)/2-4} fill={n.color} fontSize={9} fontFamily={F.mono}>{n.label}</text><text x={n.x+nW+6} y={n.y+Math.max(n.h,4)/2+8} fill={n.color} fontSize={8} fontFamily={F.mono} fontWeight={700}>{n.sub}</text></g>)}
        </svg>
      </div>
    );
  };

  /* ── DECISION DAG ── */
  const DecisionDAG=()=>{
    const W=660,H=260;
    const margin={l:28,r:28,t:38,b:28};
    const iW=W-margin.l-margin.r;
    const midY=H/2;
    const spineNodes=Array.from({length:weeks},(_,i)=>({
      id:`w${i}`,week:i+1,
      x:margin.l+(i/(weeks-1))*iW,y:midY,
      cash:weekLog[i].cashAfter,z:weekLog[i].z,
      ev:weekLog[i].event||null,
    }));
    const zColor=z=>z>K.Z_SAFE?C.green:z>K.Z_BANKRUPT?C.amber:C.red;
    return(
      <div style={{background:C.panel,borderRadius:10,padding:"14px"}}>
        <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:10}}>DECISION DAG — Timeline with event branches · Green=taken · Red=unchosen alternatives</div>
        <svg width={W} height={H} style={{display:"block",maxWidth:"100%"}}>
          <rect x={margin.l} y={midY+28} width={iW} height={H-midY-28-margin.b} fill={C.redFaint} opacity={0.35} rx={3}/>
          <text x={margin.l+4} y={H-4} fill={C.red} fontSize={7} fontFamily={F.mono} opacity={0.5}>BANKRUPT ZONE</text>
          <line x1={margin.l} y1={midY} x2={margin.l+iW} y2={midY} stroke={C.borderHi} strokeWidth={1.5} strokeDasharray="5,3"/>
          {/* Event branches */}
          {spineNodes.map(n=>{
            if(!n.ev)return null;
            const crisis=CRISES[n.ev.crisisId];
            if(!crisis)return null;
            const alts=crisis.options.filter(o=>o.id!==n.ev.choiceId);
            return alts.map((o,idx)=>{
              const angle=(idx===0?-1:1)*Math.PI/4.5;
              const bx=n.x+50*Math.cos(angle), by=n.y+50*Math.sin(angle);
              return(<g key={o.id}>
                <line x1={n.x} y1={n.y} x2={bx} y2={by} stroke={C.red} strokeWidth={1} strokeDasharray="3,3" opacity={0.4}/>
                <circle cx={bx} cy={by} r={5} fill={C.redFaint} stroke={C.red} strokeWidth={1} opacity={0.55}/>
                <text x={bx} y={by+1} textAnchor="middle" dominantBaseline="middle" fontSize={7} fontFamily={F.mono} fill={C.red} opacity={0.7}>{o.icon}</text>
              </g>);
            });
          })}
          {/* Spine nodes */}
          {spineNodes.map((n,i)=>{
            const cashDelta=i>0?n.cash-weekLog[i-1].cashAfter:0;
            const hasEv=!!n.ev;
            return(<g key={n.id}>
              {i>0&&<line x1={n.x} y1={midY-4} x2={n.x} y2={midY+4} stroke={cashDelta>0?C.green:C.red} strokeWidth={1.5} opacity={0.7}/>}
              <circle cx={n.x} cy={n.y} r={hasEv?10:8} fill={hasEv?n.ev?.color||C.amber:zColor(n.z)} opacity={0.9}/>
              {hasEv&&<text x={n.x} y={n.y+1} textAnchor="middle" dominantBaseline="middle" fontSize={9}>{n.ev.eventIcon||"⚡"}</text>}
              {!hasEv&&<text x={n.x} y={n.y+1} textAnchor="middle" dominantBaseline="middle" fill={C.bg} fontSize={7} fontFamily={F.mono} fontWeight={700}>{n.week}</text>}
              {(hasEv||i===0||i===weeks-1||i%4===0)&&(
                <text x={n.x} y={n.y-20} textAnchor="middle" fill={zColor(n.z)} fontSize={8} fontFamily={F.mono}>{fmt$(n.cash)}</text>
              )}
              {hasEv&&n.ev.choiceLabel&&<text x={n.x} y={n.y-32} textAnchor="middle" fill={C.textDim} fontSize={7.5} fontFamily={F.mono}>{n.ev.choiceLabel}</text>}
            </g>);
          })}
          {/* Legend */}
          <g transform="translate(10,8)">
            {[{c:C.green,l:"Green node = safe Z"},{c:C.amber,l:"Amber = grey zone"},{c:C.amber,l:"Event node"},{c:C.red,l:"Unchosen branch"}].map(({c,l},i)=>(
              <g key={l} transform={`translate(${i*148},0)`}>
                <circle cx={6} cy={6} r={5} fill={c} opacity={0.85}/>
                <text x={14} y={10} fill={C.textDim} fontSize={8} fontFamily={F.mono}>{l}</text>
              </g>
            ))}
          </g>
        </svg>
      </div>
    );
  };

  const TABS=[["overview","📊 Overview"],["weekly","📅 Weekly P&L"],["sankey","🌊 Capital Flow"],["dag","🔀 Decision DAG"],["events","⚡ Event Audit"]];

  return(
    <div style={{position:"fixed",inset:0,zIndex:700,background:"rgba(2,4,8,0.97)",backdropFilter:"blur(8px)",display:"flex",alignItems:"center",justifyContent:"center",padding:14}}>
      <style>{`@keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}} @keyframes pulseG{0%,100%{text-shadow:none}50%{text-shadow:0 0 20px currentColor}}`}</style>
      <div style={{background:C.bg,border:`1px solid ${C.borderHi}`,borderRadius:18,width:"100%",maxWidth:920,maxHeight:"94vh",display:"flex",flexDirection:"column",animation:"fadeIn 0.4s ease"}}>
        {/* Header */}
        <div style={{padding:"18px 22px",borderBottom:`1px solid ${C.border}`,background:`linear-gradient(135deg,${C.panel} 0%,${C.bg} 100%)`,flexShrink:0}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <div>
              <div style={{fontFamily:F.display,fontSize:26,fontWeight:700,color:C.textBright,letterSpacing:3}}>POST-SIMULATION INTELLIGENCE REPORT</div>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginTop:3}}>STORMCROW BREWERY · {role?.name?.toUpperCase()} · {weeks}-WEEK SIMULATION COMPLETE</div>
            </div>
            <div style={{textAlign:"center",padding:"4px 20px"}}>
              <div style={{fontFamily:F.display,fontSize:62,color:gradeColor,lineHeight:1,animation:"pulseG 2.5s infinite"}}>{grade}</div>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5}}>FINAL GRADE</div>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              <button onClick={onClose} style={{background:C.panel,border:`1px solid ${C.border}`,color:C.textDim,padding:"7px 16px",borderRadius:7,fontFamily:F.mono,fontSize:10,cursor:"pointer"}}>✕ CLOSE REPORT</button>
              <button onClick={onRestart} style={{background:C.blueD,color:"#fff",border:"none",padding:"7px 16px",borderRadius:7,fontFamily:F.mono,fontSize:10,cursor:"pointer",fontWeight:700}}>↺ RESTART</button>
              <button onClick={onMenu} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"7px 16px",borderRadius:7,fontFamily:F.mono,fontSize:10,cursor:"pointer"}}>⊞ ROLE SELECT</button>
            </div>
          </div>
          {/* KPI strip */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:8}}>
            {[
              {l:"Final Cash",v:fmt$(finalCash),s:`${parseFloat(roi)>0?"+":""}${roi}% ROI`,c:finalCash>budget?C.green:C.red},
              {l:"Starting Budget",v:fmt$(budget),s:role?.name,c:C.blue},
              {l:"Final Z-Score",v:finalZ.toFixed(2),s:zSt(finalZ).l,c:zSt(finalZ).c},
              {l:"Total Revenue",v:fmt$(totals.rev),s:`${weeks} weeks`,c:C.teal},
              {l:"Crisis Costs",v:fmt$(totals.crisis),s:`${decisions.length} events`,c:C.purple},
              {l:"Net Profit",v:fmt$(totals.rev-totals.totalSpend),s:totals.rev>totals.totalSpend?"Profitable":"Loss",c:totals.rev>totals.totalSpend?C.green:C.red},
            ].map(x=>(
              <div key={x.l} style={{background:C.panel,borderRadius:7,padding:"9px 11px"}}>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.2,marginBottom:3}}>{x.l}</div>
                <div style={{fontFamily:F.display,fontSize:18,color:x.c,fontWeight:700}}>{x.v}</div>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginTop:2}}>{x.s}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,flexShrink:0,background:C.surface,overflowX:"auto"}}>
          {TABS.map(([id,l])=>(
            <button key={id} onClick={()=>setSec(id)}
              style={{padding:"10px 16px",background:"none",border:"none",borderBottom:`2px solid ${sec===id?C.blue:"transparent"}`,color:sec===id?C.blue:C.textDim,fontFamily:F.mono,fontSize:10,cursor:"pointer",letterSpacing:0.5,transition:"all 0.15s",whiteSpace:"nowrap"}}>
              {l}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{flex:1,overflowY:"auto",padding:"16px 20px"}}>

          {/* OVERVIEW */}
          {sec==="overview"&&(
            <div style={{display:"flex",flexDirection:"column",gap:14,animation:"fadeIn 0.3s ease"}}>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <div style={{background:C.panel,borderRadius:9,padding:"12px 14px"}}>
                  <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:8}}>CASH TRAJECTORY</div>
                  <Sparkline data={cashHistory} color={finalCash>budget?C.teal:C.red} w={260} h={55}/>
                  <div style={{display:"flex",justifyContent:"space-between",marginTop:5}}>
                    <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>Start: {fmt$(budget)}</span>
                    <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>End: {fmt$(finalCash)}</span>
                  </div>
                </div>
                <div style={{background:C.panel,borderRadius:9,padding:"12px 14px"}}>
                  <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:8}}>Z-SCORE TRAJECTORY</div>
                  <Sparkline data={zHistory} color={finalZ>K.Z_SAFE?C.green:finalZ>K.Z_BANKRUPT?C.amber:C.red} w={260} h={55}/>
                  <div style={{display:"flex",justifyContent:"space-between",marginTop:5}}>
                    <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>Start: 2.40</span>
                    <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>End: {finalZ.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div style={{background:C.panel,borderRadius:9,padding:"12px 14px"}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:10}}>COST & REVENUE BREAKDOWN</div>
                {[{l:"Revenue Earned",v:totals.rev,c:C.green,pos:true},{l:"Operations",v:totals.opex,c:C.red},{l:"Order Costs",v:totals.order,c:C.orange},{l:"Holding Costs",v:totals.holding,c:C.amber},{l:"Crisis Costs",v:totals.crisis,c:C.purple}].map(x=>{
                  const pct=cl(x.v/totals.rev,0,1);
                  return(
                    <div key={x.l} style={{display:"flex",alignItems:"center",gap:10,marginBottom:6}}>
                      <div style={{width:96,fontSize:9,fontFamily:F.mono,color:C.textDim,flexShrink:0}}>{x.l}</div>
                      <div style={{flex:1,height:14,background:C.panel2,borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",width:`${pct*100}%`,background:x.c,borderRadius:3,opacity:0.85}}/></div>
                      <div style={{width:56,textAlign:"right",fontSize:10,fontFamily:F.mono,color:x.c,fontWeight:700}}>{fmt$(x.v)}</div>
                      <div style={{width:34,textAlign:"right",fontSize:9,fontFamily:F.mono,color:C.textDim}}>{(pct*100).toFixed(0)}%</div>
                    </div>
                  );
                })}
              </div>

              <div style={{background:`${gradeColor}0C`,border:`1px solid ${gradeColor}30`,borderRadius:9,padding:"12px 14px"}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:gradeColor,letterSpacing:1.5,marginBottom:7}}>▸ CFO PERFORMANCE ASSESSMENT — {role?.name}</div>
                <div style={{fontSize:12,fontFamily:F.ui,color:C.text,lineHeight:1.75}}>
                  {grade==="A+"&&`Outstanding execution. ${roi}% ROI with Z-Score ${finalZ.toFixed(2)} demonstrates exceptional crisis management and strategic agility across all ${weeks} weeks. Crisis response efficiency was ${decisions.filter(d=>d.choice?.zDelta>=0).length}/${decisions.length} net-positive decisions.`}
                  {grade==="A" &&`Strong performance. ${roi}% ROI with stable Z-Score reflects sound operational discipline. ${decisions.length} crises resolved — the ${decisions.find(d=>d.choice?.zDelta<0)?.crisisId?.replace(/_/g," ")||"difficult call"} was the one area where an alternative choice might have improved outcomes.`}
                  {grade==="B" &&`Adequate performance with room for improvement. Z-Score drift to ${finalZ.toFixed(2)} indicates reactive risk management. Crisis costs of ${fmt$(totals.crisis)} consumed ${(totals.crisis/budget*100).toFixed(0)}% of starting capital. Review the DAG for suboptimal decision branches.`}
                  {grade==="C" &&`Capital erosion detected. ${fmt$(totals.crisis)} in crisis costs compounded with ${fmt$(totals.holding)} in holding costs signals poor strategy-event alignment. Review the Sankey to identify the largest value bleeds and use the Strategy Simulator earlier in future runs.`}
                  {grade==="D" &&`Critical underperformance. Z-Score deteriorated to ${finalZ.toFixed(2)}. Structural vulnerabilities in the ordering policy combined with delayed crisis response cascaded costs. Full strategy review recommended. Start with Conservative policy and trigger the Simulator at the first sign of geo-tension.`}
                </div>
              </div>
            </div>
          )}

          {/* WEEKLY P&L */}
          {sec==="weekly"&&(
            <div style={{animation:"fadeIn 0.3s ease",background:C.panel,borderRadius:9,overflow:"hidden"}}>
              <table style={{width:"100%",borderCollapse:"collapse",fontFamily:F.mono,fontSize:9}}>
                <thead><tr style={{background:C.panel2}}>
                  {["Wk","Cash","Δ Cash","Z","Revenue","Opex","Orders","Holding","Crisis","Event / Decision"].map(h=>(
                    <th key={h} style={{padding:"8px 9px",textAlign:h==="Wk"||h==="Event / Decision"?"left":"right",color:C.textDim,fontSize:8,letterSpacing:0.8,borderBottom:`1px solid ${C.border}`,fontWeight:600}}>{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {weekLog.map((row,i)=>{
                    const prev=i===0?budget:weekLog[i-1].cashAfter;
                    const delta=row.cashAfter-prev;
                    const ev=row.event;
                    return(
                      <tr key={row.week} style={{borderTop:`1px solid ${C.border}`,background:ev?`${ev.color||C.amber}08`:"transparent"}}>
                        <td style={{padding:"6px 9px",color:C.textDim}}>W{row.week}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:row.cashAfter<budget*0.35?C.red:C.text}}>{fmt$(row.cashAfter)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:delta>=0?C.green:C.red,fontWeight:600}}>{delta>=0?"+":""}{fmt$(delta)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:row.z>K.Z_SAFE?C.green:row.z>K.Z_BANKRUPT?C.amber:C.red}}>{row.z.toFixed(2)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:C.green}}>{fmt$(row.revenue)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:C.textDim}}>{fmt$(row.opex)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:C.textDim}}>{fmt$(row.orderCost)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:C.textDim}}>{fmt$(row.holdingCost)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:row.crisisCost>0?C.purple:C.textDim,fontWeight:row.crisisCost>0?700:400}}>{row.crisisCost>0?fmt$(row.crisisCost):"—"}</td>
                        <td style={{padding:"6px 9px"}}>{ev?<span style={{color:ev.color||C.amber}}>{ev.eventIcon} {ev.choiceLabel}</span>:<span style={{color:C.textDim}}>—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{background:C.panel2,borderTop:`2px solid ${C.border}`}}>
                    <td style={{padding:"7px 9px",color:C.textBright,fontWeight:700}}>TOTAL</td>
                    <td style={{padding:"7px 9px",textAlign:"right",color:finalCash>budget?C.green:C.red,fontWeight:700}}>{fmt$(finalCash)}</td>
                    <td style={{padding:"7px 9px",textAlign:"right",color:finalCash>budget?C.green:C.red,fontWeight:700}}>{finalCash>budget?"+":""}{fmt$(finalCash-budget)}</td>
                    <td style={{padding:"7px 9px",textAlign:"right",color:C.textDim}}>{finalZ.toFixed(2)}</td>
                    <td style={{padding:"7px 9px",textAlign:"right",color:C.green,fontWeight:700}}>{fmt$(totals.rev)}</td>
                    <td style={{padding:"7px 9px",textAlign:"right",color:C.textDim,fontWeight:700}}>{fmt$(totals.opex)}</td>
                    <td style={{padding:"7px 9px",textAlign:"right",color:C.textDim,fontWeight:700}}>{fmt$(totals.order)}</td>
                    <td style={{padding:"7px 9px",textAlign:"right",color:C.textDim,fontWeight:700}}>{fmt$(totals.holding)}</td>
                    <td style={{padding:"7px 9px",textAlign:"right",color:C.purple,fontWeight:700}}>{fmt$(totals.crisis)}</td>
                    <td/>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {sec==="sankey"&&<div style={{animation:"fadeIn 0.3s ease"}}><SankeyDiagram/></div>}
          {sec==="dag"&&(
            <div style={{animation:"fadeIn 0.3s ease",display:"flex",flexDirection:"column",gap:12}}>
              <DecisionDAG/>
              <div style={{background:C.panel,borderRadius:9,padding:"12px 14px"}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:9}}>COUNTERFACTUAL ANALYSIS — WHAT IF YOU CHOSE DIFFERENTLY?</div>
                {decisions.map(d=>{
                  const crisis=CRISES[d.crisisId];
                  if(!crisis)return null;
                  const alts=crisis.options.filter(o=>o.id!==d.choiceId);
                  const bestAlt=alts.reduce((b,o)=>o.zDelta>b.zDelta?o:b,alts[0]);
                  const chosenOpt=crisis.options.find(o=>o.id===d.choiceId);
                  const wasOptimal=chosenOpt&&bestAlt&&chosenOpt.zDelta>=bestAlt.zDelta;
                  return(
                    <div key={d.crisisId} style={{background:C.panel2,border:`1px solid ${wasOptimal?C.green:C.amber}30`,borderRadius:7,padding:"9px 12px",marginBottom:7}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:5}}>
                        <div style={{display:"flex",gap:7,alignItems:"center"}}>
                          <span style={{fontSize:16}}>{crisis.icon}</span>
                          <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:C.textBright}}>W{d.week}: {crisis.title}</div>
                        </div>
                        <span style={{fontSize:8,fontFamily:F.mono,color:wasOptimal?C.green:C.amber,background:wasOptimal?C.greenFaint:C.amberFaint,padding:"2px 6px",borderRadius:3}}>{wasOptimal?"✓ OPTIMAL":"⚠ SUBOPTIMAL"}</span>
                      </div>
                      <div style={{display:"flex",gap:10,flexWrap:"wrap",fontSize:10,fontFamily:F.mono}}>
                        <span><span style={{color:C.textDim}}>Chosen: </span><span style={{color:C.blue}}>{chosenOpt?.icon} {chosenOpt?.label}</span><span style={{color:C.textDim}}> (ζ {chosenOpt?.zDelta>=0?"+":""}{chosenOpt?.zDelta?.toFixed(2)} · {chosenOpt?.cost>0?`−${fmt$(chosenOpt.cost)}`:chosenOpt?.cost<0?`+${fmt$(Math.abs(chosenOpt?.cost||0))}`:"Free"})</span></span>
                        {bestAlt&&<span><span style={{color:C.textDim}}>Best alt: </span><span style={{color:C.green}}>{bestAlt.icon} {bestAlt.label}</span><span style={{color:C.textDim}}> (ζ {bestAlt.zDelta>=0?"+":""}{bestAlt.zDelta.toFixed(2)})</span></span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {sec==="events"&&(
            <div style={{animation:"fadeIn 0.3s ease",display:"flex",flexDirection:"column",gap:10}}>
              {decisions.map((d,evIdx)=>{
                const crisis=CRISES[d.crisisId];
                if(!crisis)return null;
                const cashBefore=weekLog[d.week-2]?.cashAfter??budget;
                const cashAfter=weekLog[d.week-1]?.cashAfter??cashBefore;
                const cashImpact=cashAfter-cashBefore;
                const chosenOpt=crisis.options.find(o=>o.id===d.choiceId);
                return(
                  <div key={d.crisisId} style={{background:C.panel,border:`1px solid ${crisis.color||C.amber}44`,borderRadius:11,overflow:"hidden"}}>
                    <div style={{background:`linear-gradient(135deg,${crisis.color||C.amber}16,transparent)`,borderBottom:`1px solid ${crisis.color||C.amber}30`,padding:"10px 14px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                      <div style={{display:"flex",gap:9,alignItems:"center"}}>
                        <span style={{fontSize:20}}>{crisis.icon}</span>
                        <div>
                          <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:C.textBright}}>{crisis.title}</div>
                          <div style={{fontSize:9,fontFamily:F.mono,color:crisis.color||C.amber}}>Week {d.week} · {crisis.type?.toUpperCase()}</div>
                        </div>
                      </div>
                      <div style={{textAlign:"right"}}>
                        <div style={{fontSize:11,fontFamily:F.mono,color:cashImpact>=0?C.green:C.red,fontWeight:700}}>{cashImpact>=0?"+":""}{fmt$(cashImpact)} net impact</div>
                        <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>Cash: {fmt$(cashBefore)} → {fmt$(cashAfter)}</div>
                      </div>
                    </div>
                    <div style={{padding:"10px 14px"}}>
                      <div style={{display:"grid",gridTemplateColumns:`repeat(${crisis.options.length},1fr)`,gap:8}}>
                        {crisis.options.map((opt)=>{
                          const isChosen=opt.id===d.choiceId;
                          const col=crisis.color||C.amber;
                          return(
                            <div key={opt.id} style={{background:isChosen?`${col}14`:C.panel2,border:`1.5px solid ${isChosen?col:C.border}`,borderRadius:8,padding:"9px 11px"}}>
                              {isChosen&&<div style={{fontSize:8,fontFamily:F.mono,color:col,letterSpacing:1,marginBottom:4}}>✓ CHOSEN</div>}
                              <div style={{fontSize:17,marginBottom:3}}>{opt.icon}</div>
                              <div style={{fontFamily:F.mono,fontSize:10,fontWeight:700,color:isChosen?col:C.textDim,marginBottom:5}}>{opt.label}</div>
                              {[{l:"Cost",v:opt.cost===0?"Free":opt.cost<0?`+${fmt$(Math.abs(opt.cost))}`:  `-${fmt$(opt.cost)}`,c:opt.cost>0?C.red:opt.cost<0?C.green:C.textDim},{l:"Z Δ",v:`${opt.zDelta>=0?"+":""}${opt.zDelta.toFixed(2)}`,c:opt.zDelta>=0?C.green:C.red}].map(x=>(
                                <div key={x.l} style={{display:"flex",justifyContent:"space-between"}}>
                                  <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.l}</span>
                                  <span style={{fontSize:9,fontFamily:F.mono,color:x.c,fontWeight:600}}>{x.v}</span>
                                </div>
                              ))}
                              <div style={{marginTop:5,fontSize:9,fontFamily:F.ui,color:C.textDim,lineHeight:1.4}}>{opt.desc}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
              {decisions.length===0&&<div style={{textAlign:"center",padding:"40px 0",color:C.textDim,fontFamily:F.mono,fontSize:12}}>No crisis decisions recorded in this run.</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   § 12  GAMEPLAY COMPONENTS
═══════════════════════════════════════════════════════════════════ */
function CrisisCard({ crisis, onDecision, cash, z, role, week, roleWeeks }) {
  const [chosen, setChosen] = useState(null);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [hov, setHov] = useState(null);
  const col=crisis.color||C.red;

  if (chosen) {
    const opt=crisis.options.find(o=>o.id===chosen);
    return(
      <div style={{background:C.panel2,border:`2px solid ${C.green}`,borderRadius:11,padding:"12px 15px"}}>
        <div style={{display:"flex",gap:9,alignItems:"flex-start"}}>
          <span style={{fontSize:20}}>✅</span>
          <div>
            <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:C.green,marginBottom:3}}>Crisis Resolved — {opt?.label}</div>
            <div style={{fontFamily:F.ui,fontSize:11,color:C.text,lineHeight:1.55}}>{opt?.outcome}</div>
            <div style={{display:"flex",gap:7,marginTop:7}}>
              <span style={{fontSize:10,fontFamily:F.mono,color:opt?.cost>0?C.red:C.green,background:C.panel,padding:"2px 7px",borderRadius:3}}>{opt?.cost>0?"−":"+"} {fmt$(Math.abs(opt?.cost||0))}</span>
              <span style={{fontSize:10,fontFamily:F.mono,color:opt?.zDelta>=0?C.green:C.red,background:C.panel,padding:"2px 7px",borderRadius:3}}>ζ {opt?.zDelta>=0?"+":""}{opt?.zDelta?.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return(
    <>
      {showAnalysis&&<EventChoiceAnalysis event={crisis} cash={cash} z={z} roleWeeks={roleWeeks} currentWeek={week} onClose={()=>setShowAnalysis(false)}/>}
      <div style={{background:C.panel2,border:`2px solid ${col}`,borderRadius:11,overflow:"hidden",boxShadow:`0 6px 28px ${col}1A`,animation:"crisisIn 0.35s cubic-bezier(.34,1.56,.64,1)"}}>
        <div style={{background:`linear-gradient(135deg,${col}20,${col}08)`,borderBottom:`1px solid ${col}44`,padding:"11px 14px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{display:"flex",gap:9,alignItems:"center"}}>
            <span style={{fontSize:22}}>{crisis.icon}</span>
            <div>
              <div style={{fontFamily:F.mono,fontSize:13,fontWeight:700,color:C.textBright}}>{crisis.title}</div>
              <div style={{fontSize:9,fontFamily:F.mono,color:col,letterSpacing:1}}>{crisis.type?.toUpperCase()} · ⏸ PAUSED</div>
            </div>
          </div>
          <div style={{display:"flex",gap:7,alignItems:"center"}}>
            <button onClick={()=>setShowAnalysis(true)} style={{background:`${C.blue}22`,border:`1px solid ${C.blue}55`,color:C.blue,padding:"5px 11px",borderRadius:5,fontFamily:F.mono,fontSize:9,cursor:"pointer",fontWeight:700}}>📊 Simulate All Options</button>
            <div style={{fontSize:9,fontFamily:F.mono,color:col,animation:"blink 1.5s infinite"}}>● AWAITING</div>
          </div>
        </div>
        <div style={{padding:"11px 14px 0"}}>
          <p style={{fontFamily:F.ui,fontSize:12,color:C.text,lineHeight:1.65,margin:0}}>{crisis.story}</p>
          <div style={{marginTop:8,background:`${col}10`,border:`1px solid ${col}2A`,borderRadius:6,padding:"6px 9px"}}>
            <span style={{fontSize:10,fontFamily:F.mono,color:col}}>⚡ {crisis.consequence}</span>
          </div>
        </div>
        <div style={{padding:"10px 14px 13px",display:"flex",flexDirection:"column",gap:5}}>
          {crisis.options.map(opt=>(
            <button key={opt.id} onClick={()=>{setChosen(opt.id);onDecision(opt);}} onMouseEnter={()=>setHov(opt.id)} onMouseLeave={()=>setHov(null)}
              style={{background:hov===opt.id?C.panel2:C.panel,border:`1.5px solid ${hov===opt.id?C.borderHi:C.border}`,borderRadius:8,padding:"9px 12px",cursor:"pointer",textAlign:"left",transition:"all 0.12s",transform:hov===opt.id?"translateX(2px)":"none",width:"100%"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                <div style={{display:"flex",gap:7,alignItems:"flex-start",flex:1}}>
                  <span style={{fontSize:17,lineHeight:1}}>{opt.icon}</span>
                  <div>
                    <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:C.textBright,marginBottom:1}}>{opt.label}</div>
                    <div style={{fontFamily:F.ui,fontSize:10,color:C.textDim,lineHeight:1.4}}>{opt.desc}</div>
                  </div>
                </div>
                <div style={{marginLeft:9,textAlign:"right",flexShrink:0}}>
                  <div style={{fontSize:11,fontFamily:F.mono,color:opt.cost===0?C.textDim:opt.cost<0?C.green:C.red,fontWeight:700}}>{opt.cost===0?"Free":opt.cost<0?`+${fmt$(Math.abs(opt.cost))}`: `-${fmt$(opt.cost)}`}</div>
                  <div style={{fontSize:9,fontFamily:F.mono,color:opt.zDelta>=0?C.green:C.red}}>ζ {opt.zDelta>=0?"+":""}{opt.zDelta.toFixed(2)}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function RandomEventCard({ event, onAccept, onDecline }) {
  return(
    <div style={{background:C.panel2,border:`2px solid ${event.color}`,borderRadius:10,padding:"12px 14px",animation:"crisisIn 0.35s ease",marginBottom:7}}>
      <div style={{display:"flex",gap:9,alignItems:"flex-start",marginBottom:9}}>
        <span style={{fontSize:20}}>{event.icon}</span>
        <div style={{flex:1}}>
          <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:C.textBright,marginBottom:2}}>{event.title}</div>
          <div style={{fontFamily:F.ui,fontSize:11,color:C.text,lineHeight:1.55}}>{event.desc}</div>
          {event.type==="opportunity"&&(
            <div style={{marginTop:5,display:"flex",gap:5,flexWrap:"wrap"}}>
              {event.effect.revenue&&<span style={{fontSize:9,fontFamily:F.mono,color:C.green,background:C.greenFaint,padding:"1px 6px",borderRadius:3}}>+{fmt$(event.effect.revenue)}/wk</span>}
              {event.effect.cost>0&&<span style={{fontSize:9,fontFamily:F.mono,color:C.red,background:C.redFaint,padding:"1px 6px",borderRadius:3}}>−{fmt$(event.effect.cost)}</span>}
              <span style={{fontSize:9,fontFamily:F.mono,color:event.effect.zDelta>=0?C.green:C.red,background:C.panel,padding:"1px 6px",borderRadius:3}}>ζ {event.effect.zDelta>=0?"+":""}{event.effect.zDelta?.toFixed(2)}</span>
            </div>
          )}
        </div>
      </div>
      {event.type==="opportunity"?(
        <div style={{display:"flex",gap:7}}>
          <button onClick={()=>onAccept(event)} style={{flex:1,background:C.green,color:"#fff",border:"none",padding:"7px",borderRadius:6,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:"pointer"}}>✓ Accept</button>
          <button onClick={()=>onDecline(event)} style={{flex:1,background:C.panel,color:C.textDim,border:`1px solid ${C.border}`,padding:"7px",borderRadius:6,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>✕ Decline</button>
        </div>
      ):(
        <button onClick={()=>onDecline(event)} style={{width:"100%",background:C.panel,color:C.textDim,border:`1px solid ${C.border}`,padding:"7px",borderRadius:6,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>Acknowledge ↵</button>
      )}
    </div>
  );
}

function NewsTicker({ items }) {
  const [idx, setIdx] = useState(0);
  const [fade, setFade] = useState(true);
  useEffect(()=>{
    const id=setInterval(()=>{setFade(false);setTimeout(()=>{setIdx(i=>(i+1)%items.length);setFade(true);},380);},4200);
    return()=>clearInterval(id);
  },[items.length]);
  return(
    <div style={{background:C.panel2,borderBottom:`1px solid ${C.border}`,padding:"5px 18px",display:"flex",alignItems:"center",gap:10,overflow:"hidden"}}>
      <div style={{fontSize:9,fontFamily:F.mono,color:C.blue,letterSpacing:2,flexShrink:0,fontWeight:700}}>LIVE</div>
      <div style={{width:1,height:11,background:C.border}}/>
      <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,transition:"opacity 0.38s",opacity:fade?1:0,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>{items[idx]}</div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   § 13  MAIN GAME
═══════════════════════════════════════════════════════════════════ */
function Game({ role, onMenu }) {
  const [week, setWeek] = useState(1);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [cash, setCash] = useState(role.budget);
  const [z, setZ] = useState(2.4);
  const [gameOver, setGameOver] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showSim, setShowSim] = useState(false);
  const [resolved, setResolved] = useState({});
  const [randomEvents, setRandomEvents] = useState([]);
  const [dismissedEvents, setDismissedEvents] = useState(new Set());
  const [exportRoutes, setExportRoutes] = useState([]);
  const [disruptedRoutes, setDisruptedRoutes] = useState([]);
  const [currentStrategy, setCurrentStrategy] = useState("balanced");
  const [usedLevers, setUsedLevers] = useState([]);
  const [weeklyRevenue, setWeeklyRevenue] = useState(38000);
  const [morale, setMorale] = useState(75);
  const [geoTension, setGeoTension] = useState(role.id==="cfo"?60:role.id==="sc_analyst"?40:20);
  const [newsItems] = useState(()=>[...NEWS_POOL].sort(()=>Math.random()-0.5).slice(0,12));
  const [weekLog, setWeekLog] = useState([]);
  const [decisions, setDecisions] = useState([]);
  const [disruptionWeekList, setDisruptionWeekList] = useState([]);

  // Build game log for analytics
  const gameLog = useMemo(()=>({
    weekLog, decisions, budget:role.budget, finalCash:cash, finalZ:z,
    totalRevenue:weekLog.reduce((s,w)=>s+w.revenue,0),
    totalCost:weekLog.reduce((s,w)=>s+w.opex+w.orderCost+w.holdingCost,0),
    totalCrisisCost:weekLog.reduce((s,w)=>s+w.crisisCost,0),
    exportRoutes, disruptionWeeks:disruptionWeekList,
  }),[weekLog,decisions,cash,z,exportRoutes,disruptionWeekList]);

  const gameState = useMemo(()=>({
    cash, z, week, role, disruptionWeeks:disruptionWeekList, gameLog, currentStrategy, exportRoutes,
  }),[cash,z,week,role,disruptionWeekList,gameLog,currentStrategy,exportRoutes]);

  const schedule = role.crisisSchedule;
  const activeCrisisEntry = schedule.find(c=>c.w===week&&!resolved[c.id]);
  const activeCrisis = activeCrisisEntry ? CRISES[activeCrisisEntry.id] : null;

  // Pause on crisis
  useEffect(()=>{
    if (activeCrisis&&!resolved[activeCrisis.id]) { setRunning(false); setPaused(true); }
  },[week, activeCrisis?.id]);

  // Random events
  useEffect(()=>{
    if (!running||paused) return;
    if (Math.random()<role.eventRate/10) {
      const avail=RANDOM_EVENTS.filter(e=>!dismissedEvents.has(e.id));
      const pick=avail[Math.floor(Math.random()*avail.length)];
      if (pick&&randomEvents.length<role.maxSimulEvents) {
        setRandomEvents(prev=>[...prev.filter(e=>e.id!==pick.id),pick]);
        setRunning(false); setPaused(true);
        if (pick.effect.routeBlock) { setDisruptedRoutes(prev=>[...new Set([...prev,pick.effect.routeBlock])]); setDisruptionWeekList(prev=>[...prev,week]); }
        if (pick.id.includes("suez")||pick.id.includes("istanbul")) setGeoTension(t=>cl(t+12,0,100));
      }
    }
  },[week,running]);

  // Sim tick — USES K.* constants for math alignment
  useEffect(()=>{
    if (!running||paused||gameOver) return;
    const id=setInterval(()=>{
      setWeek(w=>{
        if(w>=role.weeks){setRunning(false);return w;}
        return w+1;
      });

      // Use K.* constants — same as Monte Carlo engine
      const strat=STRATEGIES[currentStrategy]||STRATEGIES.balanced;
      const disrupted=disruptedRoutes.length>0;
      const deliveryQty=strat.orderRate*(disrupted?K.DISRUPTION_MULTI+Math.random()*0.2:0.88+Math.random()*0.24);
      const demand=K.DEMAND_BASE*(strat.orderRate/120)*(1+rnd(-K.DEMAND_NOISE,K.DEMAND_NOISE));
      const inv=strat.orderRate*strat.safetyStock*4;
      const filled=Math.min(inv+deliveryQty,demand);
      const revenue=filled*K.PRICE_PER_UNIT;
      const holdingCost=Math.max(0,inv-filled)*K.HOLDING_COST_UNIT;
      const orderCost=deliveryQty*K.ORDER_COST_PER_UNIT+(disrupted?rnd(500,2000):0);
      const opex=K.BASE_OPEX+rnd(-K.OPEX_NOISE,K.OPEX_NOISE);
      const weekCost=holdingCost+orderCost+opex;

      setCash(prev=>{
        const next=cl(prev+revenue-weekCost,0,999999);
        setZ(pz=>{
          const stockoutHit=filled<demand*0.92?-rnd(0.02,0.06):0;
          const nz=cl(pz+stockoutHit+rnd(-0.06,0.05),0.4,4.0);
          if(nz<K.Z_BANKRUPT){setRunning(false);setGameOver(true);}
          // Append to weekLog
          setWeekLog(wl=>[...wl,createWeekEntry({
            week:week+1,cashBefore:prev,cashAfter:next,z:nz,
            revenue,opex,orderCost,holdingCost,crisisCost:0,
          })]);
          return nz;
        });
        return next;
      });

      setMorale(m=>cl(m+rnd(-3,3),20,100));
      setDisruptedRoutes(prev=>prev.filter(()=>Math.random()>0.20));
      setGeoTension(t=>cl(t+rnd(-2,1),0,100));
    },3000);
    return()=>clearInterval(id);
  },[running,paused,gameOver,role,currentStrategy,disruptedRoutes,week]);

  useEffect(()=>{if(week>=role.weeks&&!running&&!gameOver){setGameOver(true);}}, [week,running,gameOver,role.weeks]);

  const handleCrisisDecision=useCallback((opt)=>{
    setCash(b=>cl(b-(opt.cost>0?opt.cost:0)+(opt.cost<0?Math.abs(opt.cost):0),0,999999));
    setZ(prev=>cl(prev+opt.zDelta,0.4,3.9));
    setResolved(r=>({...r,[activeCrisis.id]:true}));
    // Log decision with full context
    setDecisions(d=>[...d,{crisisId:activeCrisis.id,week,choiceId:opt.id,choice:opt}]);
    // Append crisis cost to current week's log entry
    setWeekLog(wl=>{
      if(!wl.length) return wl;
      const last={...wl[wl.length-1]};
      last.crisisCost=(last.crisisCost||0)+(opt.cost>0?opt.cost:0);
      last.event={crisisId:activeCrisis.id,choiceId:opt.id,choiceLabel:opt.label,eventIcon:activeCrisis.icon,color:activeCrisis.color};
      last.cashAfter=cl(last.cashAfter-(opt.cost>0?opt.cost:0)+(opt.cost<0?Math.abs(opt.cost):0),0,999999);
      return [...wl.slice(0,-1),last];
    });
    setPaused(false);
    setDisruptedRoutes([]);
  },[activeCrisis,week]);

  const handleRandomAccept=useCallback((ev)=>{
    setCash(b=>cl(b-(ev.effect.cost||0)+(ev.effect.revenue||0),0,999999));
    setZ(prev=>cl(prev+(ev.effect.zDelta||0),0.4,3.9));
    if(ev.effect.routeUnlock) setExportRoutes(prev=>[...new Set([...prev,ev.effect.routeUnlock])]);
    if(ev.effect.revenue) setWeeklyRevenue(w=>w+ev.effect.revenue*0.35);
    setRandomEvents(prev=>prev.filter(e=>e.id!==ev.id));
    setDismissedEvents(prev=>new Set([...prev,ev.id]));
    if(randomEvents.filter(e=>e.id!==ev.id).length===0) setPaused(false);
  },[randomEvents]);

  const handleRandomDecline=useCallback((ev)=>{
    if(ev.effect.zDelta<0) setZ(prev=>cl(prev+(ev.effect.zDelta||0),0.4,3.9));
    if(ev.type!=="opportunity"&&ev.effect.cost) setCash(b=>cl(b-ev.effect.cost,0,999999));
    if(ev.effect.routeBlock) setDisruptedRoutes(prev=>[...new Set([...prev,ev.effect.routeBlock])]);
    setRandomEvents(prev=>prev.filter(e=>e.id!==ev.id));
    setDismissedEvents(prev=>new Set([...prev,ev.id]));
    if(randomEvents.filter(e=>e.id!==ev.id).length===0) setPaused(false);
  },[randomEvents]);

  const handleStrategyChange=useCallback((newStrat,cost)=>{
    setCash(b=>cl(b-cost,0,999999));
    setCurrentStrategy(newStrat);
  },[]);

  const handleLever=useCallback((lev)=>{
    setCash(b=>cl(b-lev.cost+(lev.revenueGain||0),0,999999));
    setZ(prev=>cl(prev+lev.zDelta,0.4,3.9));
    if(lev.moraleHit) setMorale(m=>cl(m-lev.moraleHit,0,100));
    if(lev.revenueLoss) setWeeklyRevenue(w=>Math.max(w-lev.revenueLoss,0));
    if(lev.oneTime) setUsedLevers(prev=>[...prev,lev.id]);
    if(lev.id==="air_freight"||lev.id==="dual_source") setDisruptedRoutes([]);
  },[]);

  const handleRestart=()=>{
    setWeek(1);setRunning(false);setPaused(false);setCash(role.budget);setZ(2.4);
    setGameOver(false);setShowReport(false);setResolved({});setDecisions([]);
    setRandomEvents([]);setDismissedEvents(new Set());setExportRoutes([]);
    setDisruptedRoutes([]);setCurrentStrategy("balanced");setUsedLevers([]);
    setWeekLog([]);setDisruptionWeekList([]);setWeeklyRevenue(38000);setMorale(75);
    setGeoTension(role.id==="cfo"?60:role.id==="sc_analyst"?40:20);
  };

  const st=zSt(z);
  const curStrat=STRATEGIES[currentStrategy]||STRATEGIES.balanced;
  const completedCrises=schedule.filter(c=>resolved[c.id]).length;
  const rapiRaw=cash>0?(cash/role.budget)*Math.log(Math.max(0.01,z)):0;
  const grade=rapiRaw>0.6?"A":rapiRaw>0.35?"B":rapiRaw>0.15?"C":"D";
  const gradeColor=rapiRaw>0.6?C.teal:rapiRaw>0.35?C.amber:rapiRaw>0.15?C.orange:C.red;

  return(
    <div style={{background:C.bg,minHeight:"100vh",color:C.text,fontFamily:F.ui}}>
      <style>{`*{box-sizing:border-box;}body{margin:0;} @keyframes blink{0%,100%{opacity:1}50%{opacity:0.3}} @keyframes crisisIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}} @keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}} @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.5}} input[type=range]{cursor:pointer;} ::-webkit-scrollbar{width:5px;height:5px;} ::-webkit-scrollbar-track{background:${C.panel};} ::-webkit-scrollbar-thumb{background:${C.borderHi};border-radius:3px;} @keyframes pulseG{0%,100%{text-shadow:none}50%{text-shadow:0 0 18px currentColor}}`}</style>

      {showReport&&<EndGameReport gameLog={gameLog} role={role} onClose={()=>setShowReport(false)} onRestart={handleRestart} onMenu={onMenu}/>}
      {showSim&&<StrategySimPopup gameState={gameState} onClose={()=>setShowSim(false)} onStrategyChange={handleStrategyChange} onLever={handleLever} usedLevers={usedLevers}/>}

      {/* Auto-show report when game ends */}
      {gameOver&&!showReport&&(
        <div style={{position:"fixed",inset:0,zIndex:600,background:"rgba(2,4,8,0.93)",backdropFilter:"blur(6px)",display:"flex",alignItems:"center",justifyContent:"center"}}>
          <div style={{background:C.panel,border:`2px solid ${z>=K.Z_BANKRUPT&&cash>0?C.green:C.red}`,borderRadius:16,padding:"36px 44px",maxWidth:500,width:"92%",textAlign:"center",animation:"fadeIn 0.4s ease"}}>
            <div style={{fontSize:52,marginBottom:10}}>{z>=K.Z_BANKRUPT&&cash>0?"🏆":"💸"}</div>
            <h1 style={{fontFamily:F.display,fontSize:24,color:z>=K.Z_BANKRUPT&&cash>0?C.green:C.red,margin:"0 0 8px",letterSpacing:2}}>{z>=K.Z_BANKRUPT&&cash>0?"SIMULATION COMPLETE":"BREWERY BANKRUPT"}</h1>
            <div style={{fontFamily:F.mono,fontSize:10,color:role.color,letterSpacing:2,marginBottom:14}}>{role.name.toUpperCase()}</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:20}}>
              {[{l:"Final ζ",v:`${z.toFixed(2)}`,c:st.c},{l:"Cash",v:fmt$(cash),c:cash>role.budget*0.5?C.green:C.amber},{l:"Grade",v:grade,c:gradeColor}].map(x=>(
                <div key={x.l} style={{background:C.panel2,borderRadius:8,padding:"12px 8px"}}>
                  <div style={{fontFamily:F.display,fontSize:24,color:x.c,fontWeight:700,animation:"pulseG 2s infinite"}}>{x.v}</div>
                  <div style={{fontFamily:F.mono,fontSize:9,color:C.textDim,marginTop:3}}>{x.l}</div>
                </div>
              ))}
            </div>
            <div style={{display:"flex",gap:9,justifyContent:"center",flexWrap:"wrap"}}>
              <button onClick={()=>setShowReport(true)} style={{background:`linear-gradient(135deg,${C.teal},${C.blue})`,color:"#fff",border:"none",padding:"10px 22px",borderRadius:8,fontFamily:F.mono,fontSize:12,cursor:"pointer",fontWeight:700,letterSpacing:1}}>📊 VIEW FULL REPORT</button>
              <button onClick={handleRestart} style={{background:C.panel2,color:C.text,border:`1px solid ${C.borderHi}`,padding:"10px 18px",borderRadius:8,fontFamily:F.mono,fontSize:11,cursor:"pointer",fontWeight:700}}>↺ RESTART</button>
              <button onClick={onMenu} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"10px 14px",borderRadius:8,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>⊞ ROLES</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{background:C.surface,borderBottom:`1px solid ${C.border}`,padding:"8px 18px",display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <div style={{display:"flex",alignItems:"center",gap:11}}>
          <button onClick={onMenu} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"4px 9px",borderRadius:5,fontFamily:F.mono,fontSize:9,cursor:"pointer"}}>← Roles</button>
          <div>
            <div style={{fontFamily:F.display,fontSize:17,fontWeight:700,color:C.textBright,letterSpacing:2}}>⚗ STORMCROW WAR ROOM</div>
            <div style={{fontSize:9,fontFamily:F.mono,color:role.color,letterSpacing:1.5}}>{role.emoji} {role.name.toUpperCase()}</div>
          </div>
        </div>
        <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
          <div style={{background:st.bg,border:`1px solid ${st.c}44`,borderRadius:16,padding:"4px 10px",fontFamily:F.mono,fontSize:10,color:st.c,fontWeight:700}}>ζ {z.toFixed(2)} · {st.l}</div>
          <div style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:16,padding:"4px 10px",fontFamily:F.mono,fontSize:10,color:cash<role.budget*0.3?C.red:C.green}}>{fmt$(cash)}</div>
          <div style={{background:`${curStrat.color}18`,border:`1px solid ${curStrat.color}44`,borderRadius:16,padding:"4px 10px",fontFamily:F.mono,fontSize:9,color:curStrat.color}}>{curStrat.icon} {curStrat.label}</div>
          {paused&&<div style={{background:C.redFaint,border:`1px solid ${C.red}44`,borderRadius:16,padding:"4px 10px",fontFamily:F.mono,fontSize:9,color:C.red,animation:"blink 1.5s infinite"}}>⏸ PAUSED</div>}
          <div style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:16,padding:"4px 10px",fontFamily:F.mono,fontSize:9,color:C.textDim}}>W{week}/{role.weeks}</div>
        </div>
        <div style={{display:"flex",gap:7}}>
          <button onClick={()=>setShowSim(true)} style={{background:`${C.purple}20`,border:`1px solid ${C.purple}55`,color:C.purple,padding:"6px 14px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer",fontWeight:700}}>🎛️ Simulator</button>
          {(gameOver||week>=role.weeks)&&<button onClick={()=>setShowReport(true)} style={{background:`linear-gradient(135deg,${C.teal},${C.blue})`,color:"#fff",border:"none",padding:"6px 14px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer",fontWeight:700}}>📊 Report</button>}
          <button onClick={()=>{if(!paused)setRunning(r=>!r);}} disabled={paused||gameOver||week>=role.weeks}
            style={{background:running?C.redFaint:C.blueD,color:running?C.red:C.textBright,border:`1px solid ${running?C.red:C.blue}`,padding:"6px 16px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer",fontWeight:700,opacity:paused?0.4:1,transition:"all 0.2s"}}>
            {running?"⏸ Pause":"▶ Run Sim"}
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{height:3,background:C.panel}}>
        <div style={{height:"100%",width:`${(week/role.weeks)*100}%`,background:`linear-gradient(90deg,${C.blue},${C.teal})`,transition:"width 0.8s ease"}}/>
      </div>

      <NewsTicker items={newsItems}/>

      {paused&&(activeCrisis||randomEvents.length>0)&&(
        <div style={{background:`linear-gradient(90deg,${C.redFaint},transparent)`,borderBottom:`1px solid ${C.red}40`,padding:"6px 20px",display:"flex",alignItems:"center",gap:10}}>
          <span style={{fontSize:13,animation:"blink 1s infinite"}}>⏸</span>
          <span style={{fontFamily:F.mono,fontSize:10,color:C.red,letterSpacing:0.8}}>
            PAUSED — {randomEvents.length>0?`${randomEvents.length} event${randomEvents.length>1?"s":""} awaiting response`:activeCrisis?.title.toUpperCase()} — Resolve to continue
          </span>
          <button onClick={()=>setShowSim(true)} style={{marginLeft:"auto",background:`${C.purple}18`,border:`1px solid ${C.purple}44`,color:C.purple,padding:"3px 10px",borderRadius:4,fontFamily:F.mono,fontSize:9,cursor:"pointer"}}>🎛️ Open Simulator</button>
        </div>
      )}

      {/* Main game layout */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 380px",height:"calc(100vh - 110px)",overflow:"hidden"}}>
        {/* LEFT */}
        <div style={{display:"flex",flexDirection:"column",overflow:"hidden",padding:"10px 14px",gap:10}}>
          {/* KPI row */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:7,flexShrink:0}}>
            {[
              {l:"Cash",v:fmt$(cash),s:`${((cash/role.budget-1)*100).toFixed(0)}% vs budget`,c:cash<role.budget*0.3?C.red:C.green},
              {l:"RAPI Grade",v:grade,s:rapiRaw.toFixed(3),c:gradeColor},
              {l:"Revenue/wk",v:fmt$(weeklyRevenue*0.7),s:"est. inflow",c:C.teal},
              {l:"Morale",v:`${Math.round(morale)}%`,s:morale<40?"Critical":morale<65?"Low":"Good",c:morale<40?C.red:morale<65?C.amber:C.green},
              {l:"Geo Tension",v:`${Math.round(geoTension)}%`,s:geoTension>60?"High risk":geoTension>30?"Elevated":"Nominal",c:geoTension>60?C.red:geoTension>30?C.amber:C.green},
            ].map(x=>(
              <div key={x.l} style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:7,padding:"8px 10px"}}>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1,marginBottom:2}}>{x.l}</div>
                <div style={{fontFamily:F.display,fontSize:19,fontWeight:700,color:x.c}}>{x.v}</div>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.s}</div>
              </div>
            ))}
          </div>

          {/* Weekly cash minihart */}
          {weekLog.length>1&&(
            <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:7,padding:"8px 12px",flexShrink:0}}>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:6}}>LIVE CASH HISTORY</div>
              <svg width="100%" height={40} viewBox={`0 0 400 40`} preserveAspectRatio="none">
                {(()=>{
                  const data=weekLog.map(w=>w.cashAfter);
                  const min=Math.min(...data,0),max=Math.max(...data,role.budget);
                  const scX=(i)=>(i/(data.length-1))*400;
                  const scY=(v)=>40-cl((v-min)/(max-min),0,1)*38;
                  const pts=data.map((v,i)=>`${scX(i)},${scY(v)}`).join(" ");
                  return(
                    <>
                      <polyline points={pts} fill="none" stroke={C.teal} strokeWidth={1.5} strokeLinejoin="round"/>
                      {weekLog.filter(w=>w.event).map((w,i)=>(
                        <g key={i}><line x1={scX(weekLog.indexOf(w))} y1={0} x2={scX(weekLog.indexOf(w))} y2={40} stroke={w.event.color||C.amber} strokeWidth={0.8} strokeDasharray="2,2" opacity={0.6}/></g>
                      ))}
                    </>
                  );
                })()}
              </svg>
              <div style={{display:"flex",gap:6,marginTop:4,flexWrap:"wrap"}}>
                {weekLog.filter(w=>w.event).map((w,i)=>(
                  <span key={i} style={{fontSize:8,fontFamily:F.mono,color:w.event.color||C.amber}}>{w.event.eventIcon} W{w.week}</span>
                ))}
              </div>
            </div>
          )}

          {/* Route & inventory status */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,flexShrink:0}}>
            <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 12px"}}>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:8}}>📦 SUPPLY STATUS</div>
              {[{icon:"🌿",n:"Hops",route:"hops",c:C.hopGreen},{icon:"🛢️",n:"Kegs",route:"kegs",c:C.kegBlue},{icon:"🍾",n:"Bottles",route:"bottles",c:C.bottleAmber}].map(x=>{
                const dis=disruptedRoutes.includes(x.route);
                const strat=STRATEGIES[currentStrategy]||STRATEGIES.balanced;
                const inv=Math.round(strat.orderRate*strat.safetyStock*4*(1-week/role.weeks*0.3)*(dis?0.2:1));
                const pct=cl(inv/(strat.orderRate*strat.safetyStock*6),0,1);
                return(
                  <div key={x.n} style={{marginBottom:6}}>
                    <div style={{display:"flex",justifyContent:"space-between",marginBottom:2}}>
                      <span style={{fontSize:10,fontFamily:F.mono,color:C.text}}>{x.icon} {x.n}{dis?<span style={{marginLeft:5,fontSize:8,color:C.red,background:C.redFaint,padding:"1px 4px",borderRadius:2}}>⚠ DISRUPTED</span>:""}</span>
                      <span style={{fontSize:9,fontFamily:F.mono,color:pct<0.25?C.red:x.c}}>{inv}</span>
                    </div>
                    <div style={{height:4,background:C.border,borderRadius:2}}><div style={{height:"100%",width:`${pct*100}%`,background:pct<0.25?C.red:x.c,borderRadius:2,transition:"width 0.5s"}}/></div>
                  </div>
                );
              })}
            </div>
            <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 12px"}}>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:8}}>📋 ORDERING POLICY</div>
              <div style={{display:"flex",gap:7,alignItems:"center",marginBottom:8}}>
                <span style={{fontSize:18}}>{curStrat.icon}</span>
                <div>
                  <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:curStrat.color}}>{curStrat.label}</div>
                  <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>{curStrat.orderRate||"custom"}/wk · {curStrat.safetyStock?Math.round(curStrat.safetyStock*100)+"% safety":"custom"}</div>
                </div>
              </div>
              <div style={{fontSize:10,fontFamily:F.ui,color:C.textDim,lineHeight:1.5,marginBottom:7}}>{curStrat.desc}</div>
              <button onClick={()=>setShowSim(true)} style={{width:"100%",background:`${curStrat.color}18`,border:`1px solid ${curStrat.color}44`,color:curStrat.color,padding:"5px",borderRadius:6,fontFamily:F.mono,fontSize:9,cursor:"pointer",fontWeight:700}}>🎛️ Change Strategy / Simulate →</button>
            </div>
          </div>

          {/* Export routes */}
          {exportRoutes.length>0&&(
            <div style={{background:C.panel2,border:`1px solid ${C.teal}44`,borderRadius:8,padding:"8px 12px",flexShrink:0}}>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.teal,letterSpacing:1.5,marginBottom:5}}>📦 ACTIVE EXPORT ROUTES</div>
              <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                {exportRoutes.map(r=><span key={r} style={{fontSize:9,fontFamily:F.mono,color:C.teal,background:`${C.teal}14`,border:`1px solid ${C.teal}33`,padding:"2px 8px",borderRadius:4}}>{r.replace("export_","→ ")}</span>)}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Operations panel */}
        <div style={{borderLeft:`1px solid ${C.border}`,background:C.panel,display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <div style={{padding:"10px 14px",borderBottom:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
            <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:C.textBright}}>Operations Centre</div>
            <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim,background:C.panel2,padding:"3px 7px",borderRadius:3}}>W{week} · {completedCrises}/{schedule.length} crises</span>
          </div>
          <div style={{flex:1,overflowY:"auto",padding:"10px 12px",display:"flex",flexDirection:"column",gap:10}}>
            {randomEvents.length>0&&(
              <div>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.orange,letterSpacing:2,marginBottom:7}}>⚡ {randomEvents.length} EVENT{randomEvents.length>1?"S":""} REQUIRING RESPONSE</div>
                {randomEvents.map(ev=><RandomEventCard key={ev.id} event={ev} onAccept={handleRandomAccept} onDecline={handleRandomDecline}/>)}
              </div>
            )}

            {activeCrisis&&!resolved[activeCrisis.id]&&randomEvents.length===0&&(
              <div>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.red,letterSpacing:2,marginBottom:7,animation:"blink 1.5s infinite"}}>🚨 CRITICAL CRISIS — DECISION REQUIRED</div>
                <CrisisCard crisis={activeCrisis} onDecision={handleCrisisDecision} cash={cash} z={z} role={role} week={week} roleWeeks={role.weeks}/>
              </div>
            )}

            {!activeCrisis&&randomEvents.length===0&&(
              <div>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:8}}>DECISION LOG</div>
                {decisions.length===0&&<div style={{fontFamily:F.ui,fontSize:11,color:C.textDim,textAlign:"center",padding:"24px 0"}}>No decisions made yet.<br/>Crises will appear as the simulation runs.</div>}
                {[...decisions].reverse().map((d,i)=>{
                  const crisis=CRISES[d.crisisId];
                  const opt=crisis?.options.find(o=>o.id===d.choiceId);
                  if(!crisis||!opt) return null;
                  return(
                    <div key={i} style={{background:C.panel2,border:`1px solid ${crisis.color||C.amber}2A`,borderRadius:7,padding:"8px 10px",marginBottom:6}}>
                      <div style={{display:"flex",gap:7,alignItems:"flex-start"}}>
                        <span style={{fontSize:15}}>{crisis.icon}</span>
                        <div style={{flex:1}}>
                          <div style={{display:"flex",justifyContent:"space-between"}}>
                            <div style={{fontFamily:F.mono,fontSize:10,fontWeight:700,color:C.text}}>{crisis.title}</div>
                            <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>W{d.week}</div>
                          </div>
                          <div style={{fontFamily:F.mono,fontSize:10,color:crisis.color||C.amber,marginTop:2}}>{opt.icon} {opt.label}</div>
                          <div style={{display:"flex",gap:5,marginTop:3}}>
                            <span style={{fontSize:8,fontFamily:F.mono,color:opt.cost>0?C.red:C.green,background:C.panel,padding:"1px 5px",borderRadius:2}}>{opt.cost===0?"Free":opt.cost>0?`-${fmt$(opt.cost)}`:`+${fmt$(Math.abs(opt.cost))}`}</span>
                            <span style={{fontSize:8,fontFamily:F.mono,color:opt.zDelta>=0?C.green:C.red,background:C.panel,padding:"1px 5px",borderRadius:2}}>ζ {opt.zDelta>=0?"+":""}{opt.zDelta.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div style={{padding:"10px 12px",borderTop:`1px solid ${C.border}`,flexShrink:0,background:C.panel2}}>
            <div style={{display:"flex",gap:7,marginBottom:7}}>
              {!running&&!paused&&!gameOver&&<button onClick={()=>setRunning(true)} style={{flex:1,background:C.blueD,color:"#fff",border:"none",padding:"8px",borderRadius:7,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:"pointer"}}>▶ Run Week</button>}
              {running&&<button onClick={()=>setRunning(false)} style={{flex:1,background:C.panel,color:C.amber,border:`1px solid ${C.amber}55`,padding:"8px",borderRadius:7,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:"pointer"}}>⏸ Pause</button>}
              {paused&&!activeCrisis&&randomEvents.length===0&&<button onClick={()=>{setPaused(false);setRunning(true);}} style={{flex:1,background:C.green,color:"#fff",border:"none",padding:"8px",borderRadius:7,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:"pointer"}}>▶ Continue</button>}
            </div>
            {(gameOver||week>=role.weeks)&&(
              <button onClick={()=>setShowReport(true)} style={{width:"100%",background:`linear-gradient(135deg,${C.teal},${C.blue})`,color:"#fff",border:"none",padding:"9px",borderRadius:7,fontFamily:F.mono,fontSize:12,fontWeight:700,cursor:"pointer",letterSpacing:1}}>📊 VIEW FULL REPORT →</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   § 14  ROLE SELECT SCREEN
═══════════════════════════════════════════════════════════════════ */
function RoleSelect({ onSelect }) {
  const [hov, setHov] = useState(null);
  const [confirmRole, setConfirmRole] = useState(null);

  return(
    <div style={{minHeight:"100vh",background:C.bg,color:C.text,fontFamily:F.ui,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:24}}>
      <style>{`*{box-sizing:border-box;}body{margin:0;} @keyframes fadeIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}`}</style>
      <div style={{maxWidth:860,width:"100%",animation:"fadeIn 0.5s ease"}}>
        <div style={{textAlign:"center",marginBottom:32}}>
          <div style={{fontFamily:F.display,fontSize:38,fontWeight:700,color:C.textBright,letterSpacing:4,marginBottom:6}}>⚗ STORMCROW BREWERY</div>
          <div style={{fontFamily:F.display,fontSize:20,color:C.textDim,letterSpacing:3,marginBottom:10}}>MBA SUPPLY CHAIN WAR ROOM</div>
          <div style={{fontFamily:F.mono,fontSize:10,color:C.textDim,letterSpacing:2}}>SELECT YOUR ROLE · EACH CARRIES DIFFERENT STAKES AND ANALYTICAL DEPTH</div>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:14,marginBottom:20}}>
          {ROLES.map(r=>{
            const isHov=hov===r.id;
            return(
              <div key={r.id} onMouseEnter={()=>setHov(r.id)} onMouseLeave={()=>setHov(null)} onClick={()=>setConfirmRole(r)}
                style={{background:isHov?`${r.color}14`:C.panel,border:`2px solid ${isHov?r.color:C.border}`,borderRadius:13,padding:"18px 20px",cursor:"pointer",transition:"all 0.18s",transform:isHov?"translateY(-2px)":"none"}}>
                <div style={{display:"flex",gap:11,alignItems:"flex-start",marginBottom:12}}>
                  <span style={{fontSize:32}}>{r.emoji}</span>
                  <div style={{flex:1}}>
                    <div style={{fontFamily:F.display,fontSize:20,fontWeight:700,color:isHov?r.color:C.textBright,letterSpacing:1,marginBottom:2}}>{r.name}</div>
                    <div style={{fontSize:10,fontFamily:F.mono,color:r.color,letterSpacing:1}}>{r.sub}</div>
                  </div>
                </div>
                <div style={{fontFamily:F.ui,fontSize:11,color:C.textDim,lineHeight:1.6,marginBottom:12}}>{r.description}</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:7}}>
                  {[{l:"Budget",v:fmt$(r.budget),c:C.green},{l:"Weeks",v:r.weeks,c:C.blue},{l:"Crises",v:r.crisisSchedule.length,c:r.color}].map(x=>(
                    <div key={x.l} style={{background:C.panel2,borderRadius:6,padding:"7px 9px",textAlign:"center"}}>
                      <div style={{fontFamily:F.display,fontSize:16,color:x.c,fontWeight:700}}>{x.v}</div>
                      <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.l}</div>
                    </div>
                  ))}
                </div>
                {r.id==="cfo"&&(
                  <div style={{marginTop:10,background:`${r.color}12`,border:`1px solid ${r.color}33`,borderRadius:6,padding:"5px 9px"}}>
                    <div style={{fontSize:9,fontFamily:F.mono,color:r.color}}>💼 External CEO/CFO Dashboard integration ready — share your code to connect</div>
                  </div>
                )}
                {r.infoLevel==="analyst"&&(
                  <div style={{marginTop:10,background:`${r.color}12`,border:`1px solid ${r.color}33`,borderRadius:6,padding:"5px 9px"}}>
                    <div style={{fontSize:9,fontFamily:F.mono,color:r.color}}>📊 Full Monte Carlo + Z-decomposition + RAPI scoring enabled</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div style={{textAlign:"center",fontFamily:F.mono,fontSize:10,color:C.textDim}}>
          Starting budget ranges from ${(ROLES[0].budget/1000).toFixed(0)}k (Intern) to ${(ROLES[3].budget/1000).toFixed(0)}k (CEO/CFO) · All use identical mathematical pricing models
        </div>
      </div>

      {/* Confirm modal */}
      {confirmRole&&(
        <div style={{position:"fixed",inset:0,background:"rgba(2,4,8,0.88)",backdropFilter:"blur(5px)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:900}}>
          <div style={{background:C.panel,border:`2px solid ${confirmRole.color}`,borderRadius:14,padding:"28px 32px",maxWidth:420,width:"92%",animation:"fadeIn 0.25s ease"}}>
            <div style={{textAlign:"center",marginBottom:18}}>
              <div style={{fontSize:40,marginBottom:8}}>{confirmRole.emoji}</div>
              <div style={{fontFamily:F.display,fontSize:22,color:confirmRole.color,letterSpacing:2,marginBottom:4}}>{confirmRole.name.toUpperCase()}</div>
              <div style={{fontFamily:F.mono,fontSize:10,color:C.textDim,letterSpacing:1}}>{confirmRole.sub}</div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:9,marginBottom:18}}>
              {[{l:"Budget",v:fmt$(confirmRole.budget)},{l:"Duration",v:`${confirmRole.weeks} weeks`},{l:"Crises",v:`${confirmRole.crisisSchedule.length} events`}].map(x=>(
                <div key={x.l} style={{background:C.panel2,borderRadius:7,padding:"9px",textAlign:"center"}}>
                  <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:confirmRole.color}}>{x.v}</div>
                  <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,marginTop:2}}>{x.l}</div>
                </div>
              ))}
            </div>
            <div style={{display:"flex",gap:9}}>
              <button onClick={()=>onSelect(confirmRole)} style={{flex:2,background:`linear-gradient(135deg,${confirmRole.color},${confirmRole.color}88)`,color:"#fff",border:"none",padding:"10px",borderRadius:8,fontFamily:F.mono,fontSize:13,fontWeight:700,cursor:"pointer"}}>▶ START SIMULATION</button>
              <button onClick={()=>setConfirmRole(null)} style={{flex:1,background:C.panel2,color:C.textDim,border:`1px solid ${C.border}`,padding:"10px",borderRadius:8,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>← Back</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   § 15  ROOT
═══════════════════════════════════════════════════════════════════ */
export default function App() {
  const [role, setRole] = useState(null);
  if (!role) return <RoleSelect onSelect={setRole}/>;
  return <Game role={role} onMenu={()=>setRole(null)}/>;
}
