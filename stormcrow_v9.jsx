import { useState, useEffect, useCallback, useRef, useMemo } from "react";

/* ═══════════════════════════════════════════════════════════
   DESIGN TOKENS
═══════════════════════════════════════════════════════════ */
const C = {
  bg:"#0B0F1A", panel:"#111827", panel2:"#1A2236", border:"#1E2D45",
  borderHi:"#2E4060", text:"#CBD5E1", textDim:"#64748B", textBright:"#F1F5F9",
  blue:"#3B82F6", blueD:"#1D4ED8", blueDim:"#1E3A5F",
  teal:"#14B8A6", tealDim:"#0D4038",
  green:"#22C55E", greenDim:"#14532D",
  amber:"#F59E0B", amberDim:"#451A03",
  orange:"#F97316", orangeDim:"#431407",
  red:"#EF4444", redDim:"#450A0A",
  purple:"#A855F7", purpleDim:"#2E1065",
  yellow:"#EAB308", sky:"#0EA5E9",
  hopGreen:"#4ADE80", kegBlue:"#60A5FA", bottleAmber:"#FBBF24",
  pink:"#EC4899", cyan:"#06B6D4", lime:"#84CC16",
};
const F = {
  ui:"'Inter','Segoe UI',system-ui,sans-serif",
  mono:"'JetBrains Mono','Fira Code','Courier New',monospace",
  display:"'Syne','Outfit','Segoe UI',sans-serif"
};
const cl = (v,a,b) => Math.max(a,Math.min(b,v));
const rnd = (min,max) => Math.random()*(max-min)+min;
const zSt = z => z<1.23?{l:"BANKRUPT",c:C.red,bg:C.redDim}:z<2.9?{l:"GREY ZONE",c:C.amber,bg:C.amberDim}:{l:"SAFE",c:C.green,bg:C.greenDim};
const fmt = n => n>=1000?`$${(n/1000).toFixed(0)}k`:`$${n}`;

/* ═══════════════════════════════════════════════════════════
   GEO MAP DATA — extended to Asia + Americas
═══════════════════════════════════════════════════════════ */
const MAP_W = 900, MAP_H = 500;

const CITIES = {
  // Europe / core
  leuven:    { id:"leuven",    name:"Leuven",     country:"Belgium",      x:272, y:148, icon:"⚗",  color:C.amber,       role:"brewery" },
  antwerp:   { id:"antwerp",   name:"Antwerp",    country:"Belgium",      x:268, y:136, icon:"🍾", color:C.bottleAmber, role:"supplier" },
  ghent:     { id:"ghent",     name:"Ghent",      country:"Belgium",      x:258, y:142, icon:"🛢️", color:C.kegBlue,     role:"supplier" },
  ljubljana:{ id:"ljubljana",  name:"Ljubljana",  country:"Slovenia",     x:352, y:188, icon:"🌿", color:C.hopGreen,    role:"supplier" },
  rotterdam: { id:"rotterdam", name:"Rotterdam",  country:"Netherlands",  x:278, y:128, icon:"🚢", color:C.sky,         role:"port" },
  hamburg:   { id:"hamburg",   name:"Hamburg",    country:"Germany",      x:316, y:118, icon:"⚓", color:C.sky,         role:"port" },
  munich:    { id:"munich",    name:"Munich",     country:"Germany",      x:332, y:168, icon:"🏔️", color:C.textDim,     role:"transit" },
  warsaw:    { id:"warsaw",    name:"Warsaw",     country:"Poland",       x:374, y:128, icon:"🏭", color:C.textDim,     role:"transit" },
  // Middle East / Med
  istanbul:  { id:"istanbul",  name:"Istanbul",   country:"Turkey",       x:432, y:216, icon:"🕌", color:C.purple,      role:"geopolitical" },
  beirut:    { id:"beirut",    name:"Beirut",     country:"Lebanon",      x:468, y:268, icon:"⚠️", color:C.red,         role:"geopolitical" },
  cairo:     { id:"cairo",     name:"Cairo",      country:"Egypt",        x:445, y:328, icon:"🏛️", color:C.yellow,      role:"buyer" },
  suez:      { id:"suez",      name:"Suez Canal", country:"Egypt",        x:472, y:314, icon:"🚢", color:C.teal,        role:"transit" },
  tunis:     { id:"tunis",     name:"Tunis",      country:"Tunisia",      x:318, y:302, icon:"🌍", color:C.orange,      role:"geopolitical" },
  dubai:     { id:"dubai",     name:"Dubai",      country:"UAE",          x:558, y:302, icon:"✈️", color:C.sky,         role:"buyer" },
  // Asia — NEW
  mumbai:    { id:"mumbai",    name:"Mumbai",     country:"India",        x:628, y:308, icon:"🌶️", color:C.orange,      role:"buyer" },
  singapore: { id:"singapore", name:"Singapore",  country:"Singapore",    x:720, y:360, icon:"🦁", color:C.cyan,        role:"hub" },
  tokyo:     { id:"tokyo",     name:"Tokyo",      country:"Japan",        x:808, y:218, icon:"🍱", color:C.pink,        role:"buyer" },
  shanghai:  { id:"shanghai",  name:"Shanghai",   country:"China",        x:782, y:248, icon:"🏙️", color:C.lime,        role:"buyer" },
  // Americas — NEW
  newyork:   { id:"newyork",   name:"New York",   country:"USA",          x:78,  y:188, icon:"🗽", color:C.blue,        role:"buyer" },
  saopaulo:  { id:"saopaulo",  name:"São Paulo",  country:"Brazil",       x:118, y:368, icon:"🌎", color:C.green,       role:"buyer" },
};

const ROUTES = [
  // Core supply
  { id:"hops",         from:"ljubljana",  to:"leuven",    via:[{x:352,y:188},{x:332,y:168},{x:272,y:148}], label:"Hops",          icon:"🌿", color:C.hopGreen,    weeks:4, supply:"hops" },
  { id:"kegs",         from:"ghent",      to:"leuven",    via:[{x:258,y:142},{x:272,y:148}],               label:"Kegs",          icon:"🛢️", color:C.kegBlue,     weeks:2, supply:"kegs" },
  { id:"bottles",      from:"antwerp",    to:"leuven",    via:[{x:268,y:136},{x:272,y:148}],               label:"Bottles",       icon:"🍾", color:C.bottleAmber, weeks:1, supply:"bottles" },
  // Export routes (optional unlock)
  { id:"export_cairo", from:"leuven",     to:"cairo",     via:[{x:272,y:148},{x:352,y:188},{x:432,y:216},{x:445,y:328}], label:"→ Cairo",  icon:"📦", color:C.yellow, weeks:3, optional:true },
  { id:"export_dubai", from:"leuven",     to:"dubai",     via:[{x:272,y:148},{x:432,y:216},{x:558,y:302}], label:"→ Dubai",       icon:"📦", color:C.sky,     weeks:4, optional:true },
  // New export routes
  { id:"export_mumbai",    from:"leuven", to:"mumbai",    via:[{x:272,y:148},{x:472,y:314},{x:558,y:302},{x:628,y:308}], label:"→ Mumbai",     icon:"📦", color:C.orange, weeks:5, optional:true },
  { id:"export_singapore", from:"leuven", to:"singapore", via:[{x:272,y:148},{x:472,y:314},{x:628,y:308},{x:720,y:360}], label:"→ Singapore",  icon:"📦", color:C.cyan,   weeks:6, optional:true },
  { id:"export_tokyo",     from:"leuven", to:"tokyo",     via:[{x:272,y:148},{x:720,y:360},{x:808,y:218}], label:"→ Tokyo",       icon:"📦", color:C.pink,   weeks:7, optional:true },
  { id:"export_newyork",   from:"leuven", to:"newyork",   via:[{x:272,y:148},{x:278,y:128},{x:78,y:188}],  label:"→ New York",    icon:"📦", color:C.blue,   weeks:4, optional:true },
  { id:"export_saopaulo",  from:"leuven", to:"saopaulo",  via:[{x:272,y:148},{x:78,y:188},{x:118,y:368}],  label:"→ São Paulo",   icon:"📦", color:C.green,  weeks:5, optional:true },
];

/* ═══════════════════════════════════════════════════════════
   STRATEGY SIMULATOR ENGINE
═══════════════════════════════════════════════════════════ */
const STRATEGIES = [
  { id:"conservative", label:"Conservative", icon:"🛡️", color:C.blue,   orderRate:150, safetyStock:0.30, desc:"High safety stock, higher holding cost. Resilient to disruptions." },
  { id:"balanced",     label:"Balanced",     icon:"⚖️", color:C.teal,   orderRate:120, safetyStock:0.18, desc:"Moderate buffer. Standard industry approach." },
  { id:"aggressive",   label:"Aggressive",   icon:"⚡", color:C.orange,  orderRate:100, safetyStock:0.08, desc:"Lean inventory. Higher risk, lower capital tied up." },
  { id:"custom",       label:"Custom",       icon:"🎛️", color:C.purple,  orderRate:null, safetyStock:null, desc:"Set your own order rate and safety stock level." },
];

function simulateStrategy({ orderRate, safetyStock, budget, z, weeks=16, runs=60, disruptions=[], demandMulti=1 }) {
  const results = [];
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
      // Disruption chance
      const disrupted = disruptions.some(d => d.week === w) || Math.random() < 0.06;
      const deliveryQty = disrupted ? orderRate * (0.3 + Math.random() * 0.3) : orderRate * (0.9 + Math.random() * 0.2);
      inventory += deliveryQty;

      // Demand
      const demand = orderRate * demandMulti * (0.85 + Math.random() * 0.3);
      if (inventory >= demand) {
        inventory -= demand;
        const rev = demand * 8.5 * (0.9 + Math.random() * 0.2);
        totalRevenue += rev;
        b += rev;
      } else {
        stockouts++;
        const rev = inventory * 8.5;
        totalRevenue += rev;
        b += rev;
        inventory = 0;
      }

      // Costs
      const holdingCost = inventory * 0.8;
      const orderCost = deliveryQty * 4.2 + (disrupted ? rnd(1000,3000) : 0);
      const opex = 1800 + rnd(-400,800);
      totalCost += holdingCost + orderCost + opex;
      b -= (holdingCost + orderCost + opex);

      zv = cl(zv + (Math.random() - 0.52) * 0.11, 0.5, 4.0);
      if (zv < 1.23 || b < 0) { bankrupt = true; break; }
      cashPath.push(b);
    }
    results.push({ finalCash: b, bankrupt, stockouts, totalCost, totalRevenue, cashPath, finalZ: zv });
  }

  const sorted = results.map(r => r.finalCash).sort((a,b) => a - b);
  const p = pct => sorted[Math.floor(pct * runs / 100)] ?? sorted[sorted.length - 1];
  const pBankrupt = results.filter(r => r.bankrupt).length / runs;
  const avgStockouts = results.reduce((s,r) => s + r.stockouts, 0) / runs;
  const avgCost = results.reduce((s,r) => s + r.totalCost, 0) / runs;
  const avgRevenue = results.reduce((s,r) => s + r.totalRevenue, 0) / runs;

  const bandData = Array.from({ length: weeks + 1 }, (_, i) => {
    const vals = results.map(r => r.cashPath[Math.min(i, r.cashPath.length - 1)] ?? r.cashPath[r.cashPath.length - 1]).sort((a,b) => a - b);
    return { w: i, p5: vals[Math.floor(0.05 * vals.length)] ?? 0, p25: vals[Math.floor(0.25 * vals.length)] ?? 0, p50: vals[Math.floor(0.50 * vals.length)] ?? 0, p75: vals[Math.floor(0.75 * vals.length)] ?? 0, p95: vals[Math.floor(0.95 * vals.length)] ?? 0 };
  });

  return { pBankrupt, var95: p(5), median: p(50), p75: p(75), avgStockouts, avgCost, avgRevenue, bandData };
}

/* ═══════════════════════════════════════════════════════════
   EMERGENCY LEVERS
═══════════════════════════════════════════════════════════ */
const EMERGENCY_LEVERS = [
  { id:"air_freight",    icon:"✈️",  label:"Emergency Air Freight",   cost:8500,  zDelta:0.25, desc:"Bypass blocked ground routes instantly.",       oneTime:true  },
  { id:"spot_market",    icon:"🤝",  label:"Spot Market Purchase",     cost:5200,  zDelta:0.10, desc:"Buy from broker at 2.5× market rate.",          oneTime:false },
  { id:"halt_exports",   icon:"🛑",  label:"Halt All Exports",        cost:0,     zDelta:0.05, revenueLoss:8000, desc:"Stop export orders, redirect capacity to domestic.", oneTime:false },
  { id:"hire_contractor",icon:"👷",  label:"Contract 3PL Logistics",   cost:6000,  zDelta:0.15, desc:"Bring in a third-party logistics firm for 2 weeks.", oneTime:false },
  { id:"raise_prices",   icon:"📈",  label:"Emergency Price Raise +15%",cost:-2500,zDelta:-0.05,revenueGain:6000, desc:"Protect margin. Some customers will defect.", oneTime:false },
  { id:"bank_credit",    icon:"🏦",  label:"Draw Emergency Credit Line",cost:-15000,zDelta:-0.35, desc:"Borrow $15k. Buys time but hurts Z-Score badly.", oneTime:true  },
  { id:"staff_overtime", icon:"⏰",  label:"Mandatory Staff Overtime",  cost:3200,  zDelta:0.08, moraleHit:15, desc:"Accelerate production. Morale takes a hit.", oneTime:false },
  { id:"dual_source",    icon:"🔄",  label:"Activate Dual Sourcing",   cost:4800,  zDelta:0.20, desc:"Enable backup supplier. Reduces single-point-of-failure.", oneTime:true },
];

/* ═══════════════════════════════════════════════════════════
   RANDOM EVENTS POOL — extended
═══════════════════════════════════════════════════════════ */
const RANDOM_EVENTS = [
  { id:"egypt_buyer",     icon:"🏛️", title:"New Egyptian Buyer!",         type:"opportunity", color:C.yellow,  desc:"Cairo Premium Hotels: 50 kegs/week, 3-week ship. $8k/wk revenue.", effect:{revenue:8000,cost:3500,zDelta:0.2,routeUnlock:"export_cairo"} },
  { id:"dubai_buyer",     icon:"✈️", title:"Dubai Luxury Deal!",           type:"opportunity", color:C.sky,     desc:"Dubai airport lounges: 30 kegs/wk. Prestigious. 4-week lead.", effect:{revenue:12000,cost:5000,zDelta:0.3,routeUnlock:"export_dubai"} },
  { id:"mumbai_buyer",    icon:"🌶️", title:"Mumbai Hotel Chain Order!",    type:"opportunity", color:C.orange,  desc:"Taj Hotels group in Mumbai wants 40 kegs/week. Premium segment.", effect:{revenue:14000,cost:6000,zDelta:0.3,routeUnlock:"export_mumbai"} },
  { id:"tokyo_buyer",     icon:"🍱", title:"Tokyo Craft Beer Festival!",   type:"opportunity", color:C.pink,    desc:"Roppongi craft beer festival requests 200 cases. Huge brand visibility.", effect:{revenue:18000,cost:8000,zDelta:0.4,routeUnlock:"export_tokyo"} },
  { id:"singapore_hub",   icon:"🦁", title:"Singapore Distribution Deal!", type:"opportunity", color:C.cyan,    desc:"AsiaBrews Hub offers to distribute across SE Asia from Singapore.", effect:{revenue:22000,cost:10000,zDelta:0.45,routeUnlock:"export_singapore"} },
  { id:"newyork_bar",     icon:"🗽", title:"NYC Craft Beer Bar Chain!",    type:"opportunity", color:C.blue,    desc:"Brooklyn Craft Co wants exclusive Belgian import rights. $20k/wk.", effect:{revenue:20000,cost:9000,zDelta:0.4,routeUnlock:"export_newyork"} },
  { id:"brazil_carnival", icon:"🌎", title:"Brazil Carnival Supply Deal!", type:"opportunity", color:C.green,   desc:"São Paulo carnival organizers request 500 kegs. One-time windfall.", effect:{revenue:25000,cost:11000,zDelta:0.35,routeUnlock:"export_saopaulo"} },
  { id:"suez_blocked",    icon:"🚢", title:"Suez Canal Disruption",        type:"geopolitical",color:C.red,     desc:"Container ship aground blocking the Suez Canal. Mediterranean exports delayed 2 weeks.", effect:{zDelta:-0.2,routeBlock:"export_cairo",cost:4000} },
  { id:"istanbul_tension",icon:"🕌", title:"Turkey-EU Border Dispute",     type:"geopolitical",color:C.purple,  desc:"Turkish customs imposing new EU goods checks. Hop transit delayed.", effect:{zDelta:-0.15,routeBlock:"hops",cost:2500} },
  { id:"south_china_sea", icon:"⚓", title:"South China Sea Tension",      type:"geopolitical",color:C.red,     desc:"Naval standoff disrupting East Asian shipping lanes. Singapore route at risk.", effect:{zDelta:-0.2,routeBlock:"export_singapore",cost:5000} },
  { id:"us_tariff",       icon:"🦅", title:"US 40% Beer Import Tariff",    type:"geopolitical",color:C.blue,    desc:"Washington imposes steep tariffs on European beer. NYC route economics collapse.", effect:{zDelta:-0.25,routeBlock:"export_newyork",cost:7000} },
  { id:"brazil_currency", icon:"📉", title:"Brazilian Real Collapses",     type:"geopolitical",color:C.orange,  desc:"BRL drops 30% overnight. São Paulo deal becomes unprofitable.", effect:{zDelta:-0.18,routeBlock:"export_saopaulo",cost:3500} },
  { id:"india_port_strike",icon:"🌶️","title":"Mumbai Port Workers Strike",type:"strike",      color:C.orange,  desc:"JNPT port workers have gone on indefinite strike. Mumbai deliveries suspended.", effect:{zDelta:-0.15,routeBlock:"export_mumbai",cost:2800} },
  { id:"north_sea_storm", icon:"⛈️", title:"North Sea Storm Force 9",      type:"weather",     color:C.teal,    desc:"Storm Freya battering the North Sea. Rotterdam and Antwerp operations suspended.", effect:{zDelta:-0.2,routeBlock:"bottles",cost:2200} },
  { id:"rhine_low_water", icon:"🌊", title:"Rhine Critically Low",         type:"weather",     color:C.blue,    desc:"Drought dropped Rhine levels. Barge traffic to Belgium disrupted.", effect:{zDelta:-0.12,routeBlock:"kegs",cost:1600} },
  { id:"heatwave_europe", icon:"🌡️", title:"European Heatwave",            type:"weather",     color:C.orange,  desc:"Record temperatures. Hop yield down 15%. Prices spiking.", effect:{zDelta:-0.1,cost:3800} },
  { id:"typhoon_asia",    icon:"🌀", title:"Typhoon Hits SE Asia",         type:"weather",     color:C.cyan,    desc:"Super typhoon crossing SE Asia. Singapore hub operations suspended for 5 days.", effect:{zDelta:-0.18,routeBlock:"export_singapore",cost:4200} },
  { id:"eu_subsidy",      icon:"🇪🇺", title:"EU Brewery Export Grant",      type:"opportunity", color:C.green,   desc:"EU Cohesion Fund offering €12k grant for Belgian SME exporters.", effect:{revenue:12000,zDelta:0.15,cost:0} },
  { id:"competitor_fail", icon:"🍺", title:"Rival Brewery Collapses!",     type:"opportunity", color:C.green,   desc:"Brouwerij De Wolf went bankrupt. Leuven bar contracts up for grabs.", effect:{revenue:9000,zDelta:0.25,cost:2000} },
  { id:"energy_spike",    icon:"⚡", title:"Gas Price Surge +40%",         type:"crisis",      color:C.red,     desc:"European TTF gas spiked. Brewing energy costs jump 40%.", effect:{zDelta:-0.22,cost:5500} },
  { id:"ku_leuven_party", icon:"🎓", title:"KU Leuven Graduation Week",    type:"opportunity", color:C.amber,   desc:"15,000 graduates celebrating. Local bar demand up 40%.", effect:{revenue:7000,zDelta:0.1,cost:1500} },
  { id:"rail_strike_de",  icon:"✊", title:"Deutsche Bahn Strike",         type:"strike",      color:C.orange,  desc:"German rail workers striking 72h. Keg deliveries via Frankfurt delayed.", effect:{zDelta:-0.1,routeBlock:"kegs",cost:2000} },
  { id:"cyber_probe",     icon:"💻", title:"Suspicious Network Activity",  type:"crisis",      color:C.purple,  desc:"IT flagged anomalous ERP access. Precautionary lockdown slowing ops.", effect:{zDelta:-0.08,cost:1200} },
  { id:"japan_premium",   icon:"🏮", title:"Japanese Premium Beer Boom",   type:"opportunity", color:C.pink,    desc:"Japanese beer media named Stormcrow 'Best Import 2026'. Demand surging.", effect:{revenue:16000,zDelta:0.3,cost:5000,routeUnlock:"export_tokyo"} },
];

/* ═══════════════════════════════════════════════════════════
   CRISES POOL — original + new
═══════════════════════════════════════════════════════════ */
const CRISES = {
  hop_quarantine: { id:"hop_quarantine",icon:"🚫",title:"Hop Shipment Quarantined",type:"critical",color:C.red,affectedRoute:"hops",affectedCity:"ljubljana",
    story:"Your Dragonleaf hops from Slovenia flagged at Belgian border for phytosanitary inspection. Won't clear for 3 weeks.",consequence:"No hops = no beer. Production halts in 6 days.",
    options:[
      {id:"air",label:"Emergency Air Freight",cost:12400,icon:"✈️",desc:"Fly hops from Frankfurt. Fast, very expensive.",zDelta:0.3,outcome:"Hops secured via Frankfurt. Brewing continues."},
      {id:"spot",label:"Spot Market",cost:6800,icon:"🤝",desc:"Buy at 3× from local broker.",zDelta:0.1,outcome:"Spot hops acquired. Slight quality compromise."},
      {id:"wait",label:"Wait It Out",cost:4200,icon:"⏳",desc:"Gamble on early clearance. High risk.",zDelta:-0.4,outcome:"Stockout: $4,200 penalty. CFO furious."},
    ]},
  zythos: { id:"zythos",icon:"🎉",title:"Zythos Festival Demand Surge",type:"high",color:C.amber,affectedRoute:null,affectedCity:"leuven",
    story:"Leuven's biggest beer festival in 2 weeks. Retailers ordering 34% above normal.",consequence:"Miss it and lose seasonal revenue AND bar relationships.",
    options:[
      {id:"full",label:"Full Scale-Up",cost:8000,icon:"🏭",desc:"Order all extra materials now.",zDelta:0.5,outcome:"Festival fully supplied. Revenue +34%."},
      {id:"partial",label:"Partial (60%)",cost:3500,icon:"⚖️",desc:"Meet most demand.",zDelta:0.2,outcome:"Mostly served. Revenue +18%."},
      {id:"hold",label:"Hold Position",cost:0,icon:"🛡️",desc:"Protect cash. Miss festival.",zDelta:-0.1,outcome:"Missed a major revenue window."},
    ]},
  alps_closure: { id:"alps_closure",icon:"🏔️",title:"Brenner Pass Closed",type:"high",color:C.amber,affectedRoute:"hops",affectedCity:"munich",
    story:"Rockfall closed the Brenner Pass for 72h. Steel from Milan stuck. Keg production delayed 2 weeks.",consequence:"62 kegs left. Production halts soon.",
    options:[
      {id:"france",label:"Reroute via France",cost:4200,icon:"🗺️",desc:"Longer route, near on-time.",zDelta:0.15,outcome:"Rerouted. Kegs arrive 3 days late."},
      {id:"domestic",label:"Belgian Steel",cost:9100,icon:"🏗️",desc:"Domestic source, no delay.",zDelta:0.35,outcome:"Local kegs. No disruption."},
      {id:"pivot",label:"Bottles Only",cost:-1200,icon:"🍾",desc:"Pivot production temporarily.",zDelta:-0.05,outcome:"Keg clients unhappy but managed."},
    ]},
  bottling_jam: { id:"bottling_jam",icon:"⚙️",title:"Bottling Line Failure",type:"medium",color:C.blue,affectedRoute:null,affectedCity:"leuven",
    story:"Mechanical fault jammed the bottling line. 18–36h repair. Supermarket order due tomorrow.",consequence:"Miss order = lose $8k/month supermarket contract.",
    options:[
      {id:"repair",label:"Emergency Repair",cost:3200,icon:"🔧",desc:"Overtime crew fixes in 6h.",zDelta:0.2,outcome:"Line fixed. Order fulfilled."},
      {id:"contract",label:"Contract Brewer",cost:5500,icon:"🤝",desc:"Outsource this batch.",zDelta:0.1,outcome:"Order filled. Contract retained."},
      {id:"delay",label:"Delay Order",cost:8000,icon:"📞",desc:"Notify supermarket. Risk losing them.",zDelta:-0.45,outcome:"Contract lost. Board meeting."},
    ]},
  eu_tariff: { id:"eu_tariff",icon:"🏛️",title:"EU Import Tariff — 28%",type:"geopolitical",color:C.purple,affectedRoute:"hops",affectedCity:"ljubljana",
    story:"Brussels enacted a 28% tariff on Slovenian agricultural products. Hop costs spike overnight.",consequence:"Margins collapse unless you respond immediately.",
    options:[
      {id:"absorb",label:"Absorb Cost",cost:14000,icon:"💸",desc:"Pay tariff. Protect relationships.",zDelta:-0.3,outcome:"Margins compressed. Intact."},
      {id:"belgian",label:"Belgian Hops",cost:7500,icon:"🇧🇪",desc:"Local hops. Tariff-free.",zDelta:0.1,outcome:"Recipe adjusted. Belgian hops sourced."},
      {id:"raise",label:"Raise Prices 12%",cost:-3000,icon:"📈",desc:"Pass tariff to customers.",zDelta:0.15,outcome:"Revenue protected. Some clients switch."},
    ]},
  cyber_attack: { id:"cyber_attack",icon:"💻",title:"Ransomware Attack",type:"geopolitical",color:C.purple,affectedRoute:null,affectedCity:"leuven",
    story:"ERP hit by ransomware. Inventory, orders, supplier comms offline.",consequence:"Cannot place or track orders. Risk compounding reorder failures.",
    options:[
      {id:"pay",label:"Pay Ransom",cost:18000,icon:"💰",desc:"Systems back in hours.",zDelta:-0.1,outcome:"Restored. Insurance claim filed."},
      {id:"manual",label:"Manual Ops",cost:4200,icon:"📋",desc:"Paper-based for 5 days.",zDelta:-0.25,outcome:"2 missed orders found. Survived."},
      {id:"ir",label:"Incident Response",cost:9500,icon:"🛡️",desc:"Cybersec firm restores in 36h.",zDelta:0.2,outcome:"Clean recovery. No data loss."},
    ]},
  energy_crisis: { id:"energy_crisis",icon:"⚡",title:"Energy Price Surge +60%",type:"critical",color:C.red,affectedRoute:null,affectedCity:"leuven",
    story:"European energy shock tripled industrial gas prices. Brewing costs +60% overnight.",consequence:"Operating margins go negative unless addressed.",
    options:[
      {id:"solar",label:"Solar Contract",cost:12000,icon:"☀️",desc:"Fast-track renewable deal.",zDelta:0.25,outcome:"Energy locked in. Long-term win."},
      {id:"reduce",label:"Reduce Range",cost:3500,icon:"🍺",desc:"Brew only top-margin SKUs.",zDelta:0.0,outcome:"Simplified range. Margins protected."},
      {id:"passOn",label:"Raise Prices 20%",cost:-2000,icon:"💶",desc:"Pass cost to market.",zDelta:-0.1,outcome:"Revenue/unit up. Volume −18%."},
    ]},
  compound_storm: { id:"compound_storm",icon:"🔥",title:"Compound Crisis: Strike + Storm",type:"critical",color:C.red,affectedRoute:"kegs",affectedCity:"ghent",
    story:"Trucker strike AND North Sea storm hit simultaneously. Kegs AND bottles blocked. 3 days of stock remaining.",consequence:"Total production halt unless resolved in 24h.",
    options:[
      {id:"all_in",label:"Maximum Response",cost:19500,icon:"🚀",desc:"Activate all emergency logistics.",zDelta:0.4,outcome:"Supplies restored in 36h. Expensive but saved."},
      {id:"triage",label:"Triage: Kegs Only",cost:9000,icon:"🎯",desc:"Focus budget on kegs.",zDelta:0.1,outcome:"Kegs secured. Bottles delayed."},
      {id:"accept",label:"Accept Stockout",cost:12000,icon:"📉",desc:"Take the hit.",zDelta:-0.45,outcome:"Stockout penalties mount."},
    ]},
  // NEW CRISES
  singapore_customs: { id:"singapore_customs",icon:"🦁",title:"Singapore Customs Freeze",type:"geopolitical",color:C.cyan,affectedRoute:"export_singapore",affectedCity:"singapore",
    story:"Singapore authorities have frozen all inbound alcohol shipments pending new product registration. Your Asia hub is offline.",consequence:"SE Asia distribution network collapses. 3 markets lose supply.",
    options:[
      {id:"expedite",label:"Expedite Registration",cost:11000,icon:"📋",desc:"Hire regulatory specialists. 2-week fix.",zDelta:0.2,outcome:"Registration complete. Hub restored."},
      {id:"reroute_hk",label:"Reroute via Hong Kong",cost:7200,icon:"🔄",desc:"Alternative hub. Higher cost, 1-week delay.",zDelta:0.05,outcome:"HK route working. Singapore resolved later."},
      {id:"pause_asia",label:"Pause Asia Exports",cost:0,icon:"⏸",desc:"Suspend until resolved. Lose clients.",zDelta:-0.2,outcome:"Asian clients sourced alternatives. Rebuild takes months."},
    ]},
  us_cold_snap: { id:"us_cold_snap",icon:"🥶",title:"US East Coast Cold Snap",type:"weather",color:C.blue,affectedRoute:"export_newyork",affectedCity:"newyork",
    story:"Polar vortex event has shut down the Port of New York/New Jersey. Your America-bound shipments are stuck at sea.",consequence:"NYC clients run out of stock in 4 days.",
    options:[
      {id:"boston",label:"Reroute via Boston",cost:4800,icon:"🚢",desc:"Alternative port, $4.8k extra freight.",zDelta:0.1,outcome:"Shipment diverted. Clients satisfied."},
      {id:"airfreight_us",label:"Air Freight NYC",cost:16000,icon:"✈️",desc:"Fly 2 pallets express. Very costly.",zDelta:0.25,outcome:"On-time delivery. Clients impressed."},
      {id:"delay_us",label:"Delay Shipment",cost:3000,icon:"⏳",desc:"Wait out the storm. Penalty clause.",zDelta:-0.1,outcome:"Late delivery. Penalty paid. Relationship strained."},
    ]},
  brazil_logistics: { id:"brazil_logistics",icon:"🌎",title:"Brazil Customs & Logistics Crisis",type:"geopolitical",color:C.green,affectedRoute:"export_saopaulo",affectedCity:"saopaulo",
    story:"Brazilian Receita Federal launched a full audit of imported beverages. All inbound shipments impounded indefinitely.",consequence:"$25k worth of product stuck at São Paulo customs.",
    options:[
      {id:"broker",label:"Hire Customs Broker",cost:8500,icon:"🤝",desc:"Local specialist navigates bureaucracy.",zDelta:0.15,outcome:"Shipment released in 8 days. Broker cost justified."},
      {id:"write_off",label:"Write Off & Exit",cost:25000,icon:"📝",desc:"Accept the loss. Exit Brazil market.",zDelta:-0.2,outcome:"Brazil market abandoned. Focus on profitable routes."},
      {id:"legal",label:"Legal Challenge",cost:12000,icon:"⚖️",desc:"Take it to federal court.",zDelta:-0.1,outcome:"Case pending. 60-day freeze on route."},
    ]},
  japan_earthquake: { id:"japan_earthquake",icon:"🏮",title:"Japan: 6.8 Magnitude Earthquake",type:"critical",color:C.pink,affectedRoute:"export_tokyo",affectedCity:"tokyo",
    story:"A 6.8 magnitude earthquake has struck near Tokyo. Port infrastructure damaged. All inbound freight suspended for 2 weeks.",consequence:"Japanese retailer contract has a force majeure clause — but you risk losing the relationship.",
    options:[
      {id:"humanitarian",label:"Donate Stock",cost:5000,icon:"❤️",desc:"Send emergency supplies. PR win.",zDelta:0.3,outcome:"Widely covered. Japanese media praises Stormcrow. Relationship strengthened."},
      {id:"wait_japan",label:"Wait and Hold",cost:0,icon:"⏳",desc:"Pause. Resume when port opens.",zDelta:0.0,outcome:"Client patient. Resumes in 3 weeks."},
      {id:"cancel_japan",label:"Cancel & Pivot",cost:2000,icon:"🔄",desc:"Redirect stock to Singapore hub.",zDelta:0.05,outcome:"Japan account paused. Singapore absorbs volume."},
    ]},
};

const LEVEL_SCHEDULE = {
  1:[{w:3,id:"hop_quarantine"},{w:5,id:"zythos"},{w:8,id:"bottling_jam"}],
  2:[{w:2,id:"zythos"},{w:4,id:"alps_closure"},{w:6,id:"hop_quarantine"},{w:9,id:"bottling_jam"},{w:12,id:"eu_tariff"}],
  3:[{w:2,id:"hop_quarantine"},{w:4,id:"eu_tariff"},{w:6,id:"alps_closure"},{w:8,id:"cyber_attack"},{w:10,id:"energy_crisis"},{w:12,id:"singapore_customs"},{w:13,id:"compound_storm"},{w:15,id:"zythos"}],
  4:[{w:1,id:"energy_crisis"},{w:3,id:"hop_quarantine"},{w:4,id:"eu_tariff"},{w:5,id:"compound_storm"},{w:6,id:"japan_earthquake"},{w:7,id:"cyber_attack"},{w:9,id:"alps_closure"},{w:11,id:"us_cold_snap"},{w:12,id:"brazil_logistics"},{w:13,id:"singapore_customs"},{w:14,id:"compound_storm"},{w:15,id:"energy_crisis"},{w:17,id:"zythos"}],
};

const LEVELS = [
  {id:1,name:"Rookie Manager",emoji:"🟢",sub:"Learn the ropes",budget:100000,weeks:12,eventRate:0.15,maxSimulEvents:1,color:C.green},
  {id:2,name:"Supply Chain Manager",emoji:"🟡",sub:"Pressure builds",budget:80000,weeks:14,eventRate:0.30,maxSimulEvents:2,color:C.amber},
  {id:3,name:"Operations Director",emoji:"🟠",sub:"Geopolitics & cascades",budget:65000,weeks:16,eventRate:0.50,maxSimulEvents:3,color:C.orange},
  {id:4,name:"Chaos Mode",emoji:"🔴",sub:"Nothing is safe",budget:50000,weeks:18,eventRate:0.72,maxSimulEvents:4,color:C.red},
];

const NEWS_POOL = [
  "⚡ EU energy futures hit 18-month high amid Russian pipeline talks",
  "🌡️ WMO warns above-average temperatures across Central Europe this season",
  "🍺 Belgian craft beer exports up 12% YoY — Flanders leads growth",
  "⚓ Rotterdam port congestion at 3-week high following container backlog",
  "🏛️ EU–Turkey customs negotiations stall for third consecutive month",
  "🌿 Slovenian hop harvest forecast 8% below average due to late frosts",
  "🚢 Suez Canal transit fees raised 22% effective next quarter",
  "🇧🇪 National Bank of Belgium raises SME lending rate by 25bps",
  "🍺 Zythos Beer Festival early ticket sales up 18% vs last year",
  "💻 Europol warns surge in ransomware targeting EU manufacturing SMEs",
  "🇪🇬 Egypt resumes EU food import discussions after 6-month freeze",
  "🌊 Rhine water levels forecast to drop below barge minimum next month",
  "⚠️ Security alert: elevated threat in Eastern Mediterranean shipping lanes",
  "🦁 Singapore MAS warns of trade finance tightening across ASEAN",
  "🏮 Japanese premium spirits imports up 34% — Belgian craft well positioned",
  "🗽 NYC hospitality sector rebounds; craft imports at record volumes",
  "🌎 Brazil's central bank raises rates; importers face currency headwinds",
  "🌀 National Hurricane Center tracking tropical development near Philippines",
  "⚓ South China Sea patrols intensified; commercial vessel delays reported",
  "🌶️ India hotel sector boom; premium imported beverages in high demand",
];

/* ═══════════════════════════════════════════════════════════
   MONTE CARLO ENGINE
═══════════════════════════════════════════════════════════ */
function runMonteCarlo(budget, z, cost, zDelta, weeks=12, runs=60) {
  const results = [];
  for (let r=0; r<runs; r++) {
    let b = budget - cost;
    let zv = cl(z + zDelta, 0.5, 4.0);
    let bankrupt = false;
    const path = [b];
    for (let w=0; w<weeks; w++) {
      const shock = (Math.random()-0.48)*4800 + (Math.random()-0.5)*2200;
      const zShock = (Math.random()-0.52)*0.12;
      b = cl(b - 2100 + shock, -50000, 999999);
      zv = cl(zv + zShock, 0.4, 4.0);
      path.push(b);
      if (zv < 1.23) { bankrupt = true; break; }
    }
    results.push({ finalCash: b, bankrupt, path });
  }
  const sorted = results.map(r=>r.finalCash).sort((a,b)=>a-b);
  const pBankrupt = results.filter(r=>r.bankrupt).length / runs;
  const p = pct => sorted[Math.floor(pct*runs/100)] ?? sorted[sorted.length-1];
  const bandData = Array.from({length:weeks+1},(_,i) => {
    const vals = results.map(r=>r.path[Math.min(i,r.path.length-1)]).sort((a,b)=>a-b);
    return { w:i, p5:vals[Math.floor(0.05*vals.length)]??0, p25:vals[Math.floor(0.25*vals.length)]??0, p50:vals[Math.floor(0.50*vals.length)]??0, p75:vals[Math.floor(0.75*vals.length)]??0, p95:vals[Math.floor(0.95*vals.length)]??0 };
  });
  return { pBankrupt, var95: p(5), median: p(50), p75: p(75), bandData };
}

/* ═══════════════════════════════════════════════════════════
   STRATEGY SIMULATOR PANEL
═══════════════════════════════════════════════════════════ */
function StrategySimulator({ budget, z, onClose, currentStrategy, onStrategyChange, usedLevers, onLever, morale }) {
  const [customRate, setCustomRate] = useState(115);
  const [customStock, setCustomStock] = useState(15);
  const [simResults, setSimResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [activeStrats, setActiveStrats] = useState(["conservative","balanced","aggressive"]);
  const [selectedTab, setSelectedTab] = useState("compare");

  const runSim = () => {
    setRunning(true);
    setTimeout(() => {
      const disruptions = Math.random() > 0.5 ? [{week:3},{week:8}] : [{week:5}];
      const results = {};
      STRATEGIES.forEach(s => {
        const rate = s.id==="custom" ? customRate : s.orderRate;
        const stock = s.id==="custom" ? customStock/100 : s.safetyStock;
        if (!activeStrats.includes(s.id)) return;
        results[s.id] = simulateStrategy({ orderRate:rate, safetyStock:stock, budget, z, weeks:16, runs:80, disruptions });
      });
      setSimResults(results);
      setRunning(false);
    }, 600);
  };

  const W=340, H=160, p={t:10,r:10,b:26,l:48};
  const iW=W-p.l-p.r, iH=H-p.t-p.b;

  const renderChart = (results) => {
    const allVals = Object.values(results).flatMap(r => r.bandData.flatMap(d => [d.p5, d.p95]));
    const minY = Math.min(...allVals, 0);
    const maxY = Math.max(...allVals, budget*1.1);
    const weeks = results[Object.keys(results)[0]].bandData.length;
    const scX = i => (i/(weeks-1))*iW;
    const scY = v => iH - cl((v-minY)/(maxY-minY),0,1)*iH;
    const line = (data, k) => data.map((d,i)=>`${i===0?"M":"L"}${scX(i)},${scY(d[k])}`).join(" ");

    return (
      <svg width={W} height={H}>
        <g transform={`translate(${p.l},${p.t})`}>
          {[0, budget*0.5, budget].map((v,i)=>(
            <g key={i}>
              <line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.6}/>
              <text x={-4} y={scY(v)+4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>${Math.round(v/1000)}k</text>
            </g>
          ))}
          <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.7}/>
          {Object.entries(results).map(([sid, r]) => {
            const s = STRATEGIES.find(x=>x.id===sid);
            if (!s) return null;
            return (
              <g key={sid}>
                <path d={line(r.bandData,"p50")} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" opacity={0.9}/>
                <path d={[...r.bandData.map((d,i)=>`${i===0?"M":"L"}${scX(i)},${scY(d.p25)}`), ...r.bandData.slice().reverse().map((d,i)=>`L${scX(r.bandData.length-1-i)},${scY(d.p75)}`)].join(" ")} fill={s.color} fillOpacity={0.08}/>
              </g>
            );
          })}
          {[0,4,8,12,16].map(i=>i<weeks?<text key={i} x={scX(i)} y={iH+18} textAnchor="middle" fill={C.textDim} fontSize={8} fontFamily={F.mono}>W{i}</text>:null)}
        </g>
      </svg>
    );
  };

  return (
    <div style={{position:"fixed",inset:0,zIndex:300,background:"rgba(0,0,0,0.75)",backdropFilter:"blur(4px)",display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:C.panel,border:`1px solid ${C.borderHi}`,borderRadius:16,width:"100%",maxWidth:840,maxHeight:"90vh",overflowY:"auto",display:"flex",flexDirection:"column"}}>
        {/* Header */}
        <div style={{padding:"16px 20px",borderBottom:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
          <div>
            <div style={{fontFamily:F.display,fontSize:18,fontWeight:700,color:C.textBright}}>🎛️ Strategy Simulator</div>
            <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,marginTop:2,letterSpacing:1}}>COMPARE ORDERING POLICIES · MONTE CARLO · EMERGENCY LEVERS</div>
          </div>
          <button onClick={onClose} style={{background:C.panel2,border:`1px solid ${C.border}`,color:C.textDim,padding:"6px 14px",borderRadius:7,fontFamily:F.ui,fontSize:12,cursor:"pointer"}}>✕ Close</button>
        </div>

        {/* Tabs */}
        <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,flexShrink:0}}>
          {[["compare","📊 Compare Strategies"],["levers","🚨 Emergency Levers"],["policy","🔄 Change Policy"]].map(([id,label])=>(
            <button key={id} onClick={()=>setSelectedTab(id)}
              style={{padding:"10px 18px",background:"none",border:"none",borderBottom:`2px solid ${selectedTab===id?C.blue:"transparent"}`,color:selectedTab===id?C.blue:C.textDim,fontFamily:F.mono,fontSize:11,cursor:"pointer",letterSpacing:0.5}}>
              {label}
            </button>
          ))}
        </div>

        <div style={{padding:"16px 20px",flex:1}}>

          {/* ── COMPARE STRATEGIES ── */}
          {selectedTab==="compare" && (
            <div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:16}}>
                {STRATEGIES.map(s=>{
                  const active = activeStrats.includes(s.id);
                  const isCurrent = currentStrategy===s.id;
                  return (
                    <div key={s.id} style={{background:active?`${s.color}12`:C.panel2,border:`1.5px solid ${active?s.color:C.border}`,borderRadius:10,padding:"12px 14px",cursor:"pointer",transition:"all 0.15s"}}
                      onClick={()=>setActiveStrats(prev=>prev.includes(s.id)?prev.filter(x=>x!==s.id):[...prev,s.id])}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                        <div style={{display:"flex",gap:8,alignItems:"center"}}>
                          <span style={{fontSize:18}}>{s.icon}</span>
                          <div>
                            <div style={{fontFamily:F.ui,fontSize:12,fontWeight:700,color:active?s.color:C.textDim}}>{s.label}</div>
                            {isCurrent && <div style={{fontSize:9,fontFamily:F.mono,color:C.green,letterSpacing:1}}>● CURRENT POLICY</div>}
                          </div>
                        </div>
                        <div style={{width:16,height:16,borderRadius:4,background:active?s.color:C.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,color:"#fff",flexShrink:0}}>
                          {active?"✓":""}
                        </div>
                      </div>
                      {s.id==="custom" ? (
                        <div style={{display:"flex",flexDirection:"column",gap:6}}>
                          <div>
                            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,marginBottom:3}}>ORDER RATE: {customRate}/wk</div>
                            <input type="range" min={80} max={200} value={customRate} onChange={e=>setCustomRate(+e.target.value)}
                              style={{width:"100%",accentColor:s.color}} onClick={e=>e.stopPropagation()}/>
                          </div>
                          <div>
                            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,marginBottom:3}}>SAFETY STOCK: {customStock}%</div>
                            <input type="range" min={5} max={40} value={customStock} onChange={e=>setCustomStock(+e.target.value)}
                              style={{width:"100%",accentColor:s.color}} onClick={e=>e.stopPropagation()}/>
                          </div>
                        </div>
                      ) : (
                        <div style={{display:"flex",gap:8}}>
                          <span style={{fontSize:10,fontFamily:F.mono,color:C.textDim,background:C.panel,padding:"2px 7px",borderRadius:4}}>{s.orderRate}/wk</span>
                          <span style={{fontSize:10,fontFamily:F.mono,color:C.textDim,background:C.panel,padding:"2px 7px",borderRadius:4}}>{(s.safetyStock*100).toFixed(0)}% buffer</span>
                        </div>
                      )}
                      <div style={{fontSize:10,fontFamily:F.ui,color:C.textDim,marginTop:5,lineHeight:1.4}}>{s.desc}</div>
                    </div>
                  );
                })}
              </div>

              <button onClick={runSim} disabled={running||activeStrats.length===0}
                style={{width:"100%",background:running?C.panel2:C.blueD,color:running?C.textDim:C.textBright,border:`1px solid ${running?C.border:C.blue}`,padding:"10px",borderRadius:8,fontFamily:F.ui,fontSize:13,fontWeight:700,cursor:running?"not-allowed":"pointer",marginBottom:16,transition:"all 0.2s"}}>
                {running?"⏳ Running 80 simulations per strategy…":"▶ Simulate All Selected Strategies"}
              </button>

              {simResults && (
                <div>
                  {/* Fan chart */}
                  <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:10,padding:"14px",marginBottom:14}}>
                    <div style={{fontFamily:F.ui,fontSize:12,fontWeight:700,color:C.textBright,marginBottom:10}}>Cash Flow Trajectories (median + IQR band)</div>
                    <div style={{display:"flex",gap:10,marginBottom:8,flexWrap:"wrap"}}>
                      {Object.keys(simResults).map(sid=>{
                        const s=STRATEGIES.find(x=>x.id===sid);
                        return <div key={sid} style={{display:"flex",gap:4,alignItems:"center"}}><div style={{width:20,height:3,background:s.color,borderRadius:2}}/><span style={{fontSize:9,fontFamily:F.mono,color:s.color}}>{s.label}</span></div>;
                      })}
                    </div>
                    {renderChart(simResults)}
                  </div>

                  {/* Side-by-side metrics */}
                  <div style={{fontFamily:F.ui,fontSize:12,fontWeight:700,color:C.textBright,marginBottom:8}}>Side-by-Side Comparison</div>
                  <div style={{overflowX:"auto"}}>
                    <table style={{width:"100%",borderCollapse:"collapse",fontFamily:F.mono,fontSize:11}}>
                      <thead>
                        <tr style={{borderBottom:`1px solid ${C.border}`}}>
                          <th style={{padding:"8px 12px",textAlign:"left",color:C.textDim,fontWeight:600,fontSize:10}}>METRIC</th>
                          {Object.keys(simResults).map(sid=>{
                            const s=STRATEGIES.find(x=>x.id===sid);
                            return <th key={sid} style={{padding:"8px 12px",textAlign:"center",color:s.color,fontWeight:700}}>{s.icon} {s.label}</th>;
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { label:"💸 Avg Total Cost",   key:"avgCost",       fmt:v=>`$${Math.round(v/1000)}k`, better:"min" },
                          { label:"💰 Median Cash End",  key:"median",        fmt:v=>`$${Math.round(v/1000)}k`, better:"max" },
                          { label:"📉 VaR (5th pct)",    key:"var95",         fmt:v=>`$${Math.round(v/1000)}k`, better:"max" },
                          { label:"🚫 Avg Stockouts",    key:"avgStockouts",  fmt:v=>`${v.toFixed(1)}/run`,     better:"min" },
                          { label:"💀 Bankruptcy Risk",  key:"pBankrupt",     fmt:v=>`${(v*100).toFixed(0)}%`,  better:"min" },
                          { label:"📈 Avg Revenue",      key:"avgRevenue",    fmt:v=>`$${Math.round(v/1000)}k`, better:"max" },
                        ].map(row=>{
                          const vals = Object.entries(simResults).map(([sid,r])=>({sid, v:r[row.key]}));
                          const best = row.better==="min" ? Math.min(...vals.map(x=>x.v)) : Math.max(...vals.map(x=>x.v));
                          return (
                            <tr key={row.label} style={{borderBottom:`1px solid ${C.border}`}}>
                              <td style={{padding:"7px 12px",color:C.textDim,fontSize:10}}>{row.label}</td>
                              {vals.map(({sid,v})=>{
                                const s=STRATEGIES.find(x=>x.id===sid);
                                const isBest=Math.abs(v-best)<0.001;
                                return <td key={sid} style={{padding:"7px 12px",textAlign:"center",color:isBest?s.color:C.text,fontWeight:isBest?700:400,background:isBest?`${s.color}10`:"none"}}>{row.fmt(v)}{isBest?" ★":""}</td>;
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div style={{marginTop:12,background:`${C.blue}10`,border:`1px solid ${C.blue}33`,borderRadius:8,padding:"10px 12px"}}>
                    <div style={{fontSize:11,fontFamily:F.mono,color:C.blue,marginBottom:4}}>💡 KEY INSIGHT</div>
                    <div style={{fontSize:12,fontFamily:F.ui,color:C.text,lineHeight:1.6}}>
                      The Conservative strategy costs more in normal times but has significantly fewer stockouts and lower bankruptcy risk during disruptions. The Aggressive strategy maximises revenue in calm conditions but is fragile under simultaneous shocks.
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── EMERGENCY LEVERS ── */}
          {selectedTab==="levers" && (
            <div>
              <div style={{fontSize:12,fontFamily:F.ui,color:C.text,lineHeight:1.6,marginBottom:14,background:`${C.amber}10`,border:`1px solid ${C.amber}33`,borderRadius:8,padding:"10px 12px"}}>
                ⚡ Emergency levers can be pulled at any time during the simulation. They have immediate effects on cash, Z-Score, and morale. One-time levers cannot be reused.
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                {EMERGENCY_LEVERS.map(lev=>{
                  const used = usedLevers.includes(lev.id) && lev.oneTime;
                  return (
                    <div key={lev.id} style={{background:used?C.panel:C.panel2,border:`1.5px solid ${used?C.border:C.borderHi}`,borderRadius:10,padding:"12px 14px",opacity:used?0.45:1}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                        <div style={{display:"flex",gap:8,alignItems:"center"}}>
                          <span style={{fontSize:20}}>{lev.icon}</span>
                          <div style={{fontFamily:F.ui,fontSize:11,fontWeight:700,color:C.textBright}}>{lev.label}</div>
                        </div>
                        {lev.oneTime && <span style={{fontSize:9,fontFamily:F.mono,color:C.orange,background:C.orangeDim,padding:"2px 5px",borderRadius:3}}>ONE-TIME</span>}
                      </div>
                      <div style={{fontSize:11,fontFamily:F.ui,color:C.textDim,lineHeight:1.45,marginBottom:8}}>{lev.desc}</div>
                      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:8}}>
                        <span style={{fontSize:10,fontFamily:F.mono,color:lev.cost<0?C.green:C.red,background:lev.cost<0?C.greenDim:C.redDim,padding:"2px 7px",borderRadius:4}}>
                          {lev.cost<0?`+${fmt(Math.abs(lev.cost))}`:`−${fmt(lev.cost)}`}
                        </span>
                        <span style={{fontSize:10,fontFamily:F.mono,color:lev.zDelta>=0?C.green:C.red,background:C.panel,padding:"2px 7px",borderRadius:4}}>ζ {lev.zDelta>=0?"+":""}{lev.zDelta.toFixed(2)}</span>
                        {lev.moraleHit && <span style={{fontSize:10,fontFamily:F.mono,color:C.amber,background:C.amberDim,padding:"2px 7px",borderRadius:4}}>morale −{lev.moraleHit}</span>}
                        {lev.revenueGain && <span style={{fontSize:10,fontFamily:F.mono,color:C.green,background:C.greenDim,padding:"2px 7px",borderRadius:4}}>+${lev.revenueGain/1000}k rev</span>}
                      </div>
                      <button disabled={used} onClick={()=>onLever(lev)}
                        style={{width:"100%",background:used?C.border:C.blueD,color:used?C.textDim:C.textBright,border:"none",padding:"7px",borderRadius:6,fontFamily:F.ui,fontSize:11,fontWeight:700,cursor:used?"not-allowed":"pointer"}}>
                        {used?"✓ Already Used":"⚡ Pull Lever"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── CHANGE POLICY ── */}
          {selectedTab==="policy" && (
            <div>
              <div style={{fontSize:12,fontFamily:F.ui,color:C.text,lineHeight:1.6,marginBottom:14,background:`${C.teal}10`,border:`1px solid ${C.teal}33`,borderRadius:8,padding:"10px 12px"}}>
                🔄 Your ordering policy can be changed at any point in response to events. The new policy takes effect on the next simulation week. Changes have transition costs.
              </div>
              <div style={{marginBottom:14}}>
                <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:10}}>CURRENT POLICY</div>
                {(() => {
                  const s = STRATEGIES.find(x=>x.id===currentStrategy) || STRATEGIES[1];
                  return (
                    <div style={{background:`${s.color}15`,border:`2px solid ${s.color}`,borderRadius:10,padding:"12px 16px",display:"flex",gap:12,alignItems:"center"}}>
                      <span style={{fontSize:28}}>{s.icon}</span>
                      <div>
                        <div style={{fontFamily:F.ui,fontSize:14,fontWeight:700,color:s.color}}>{s.label}</div>
                        <div style={{fontSize:11,fontFamily:F.ui,color:C.text}}>{s.desc}</div>
                        {s.orderRate && <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,marginTop:4}}>{s.orderRate} units/week · {(s.safetyStock*100).toFixed(0)}% safety buffer</div>}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:10}}>SWITCH TO</div>
              <div style={{display:"flex",flexDirection:"column",gap:8}}>
                {STRATEGIES.filter(s=>s.id!==currentStrategy).map(s=>{
                  const transitionCost = s.orderRate < (STRATEGIES.find(x=>x.id===currentStrategy)?.orderRate||120) ? 1200 : 800;
                  return (
                    <div key={s.id} style={{background:C.panel2,border:`1px solid ${C.borderHi}`,borderRadius:10,padding:"12px 14px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                      <div style={{display:"flex",gap:10,alignItems:"center",flex:1}}>
                        <span style={{fontSize:22}}>{s.icon}</span>
                        <div>
                          <div style={{fontFamily:F.ui,fontSize:12,fontWeight:700,color:s.color}}>{s.label}</div>
                          <div style={{fontSize:11,fontFamily:F.ui,color:C.textDim}}>{s.desc}</div>
                          <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,marginTop:2}}>Transition cost: <span style={{color:C.amber}}>${transitionCost.toLocaleString()}</span></div>
                        </div>
                      </div>
                      <button onClick={()=>onStrategyChange(s.id, transitionCost)}
                        style={{background:s.color,color:"#fff",border:"none",padding:"8px 16px",borderRadius:7,fontFamily:F.ui,fontSize:12,fontWeight:700,cursor:"pointer",flexShrink:0}}>
                        Switch →
                      </button>
                    </div>
                  );
                })}
              </div>

              <div style={{marginTop:14,background:`${C.purple}10`,border:`1px solid ${C.purple}33`,borderRadius:8,padding:"10px 12px"}}>
                <div style={{fontSize:11,fontFamily:F.mono,color:C.purple,marginBottom:4}}>💡 POLICY CHANGE TACTICS</div>
                <div style={{fontSize:12,fontFamily:F.ui,color:C.text,lineHeight:1.65}}>
                  Switch to <span style={{color:C.blue,fontWeight:700}}>Conservative</span> before a known disruption window. Switch to <span style={{color:C.orange,fontWeight:700}}>Aggressive</span> during stable periods to preserve cash. <span style={{color:C.purple,fontWeight:700}}>Custom</span> lets you fine-tune for specific scenarios.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   GEO MAP — extended
═══════════════════════════════════════════════════════════ */
function GeoMap({ activeRoutes, disruptedRoutes, selectedCity, onSelectCity, exportRoutes, flashCities, geoTension }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT(p => (p+0.006)%1), 50);
    return () => clearInterval(id);
  }, []);

  const getLerp = (pts, prog) => {
    const n = pts.length-1;
    const seg = Math.min(Math.floor(prog*n), n-1);
    const segT = prog*n - seg;
    return { x: pts[seg].x+(pts[seg+1].x-pts[seg].x)*segT, y: pts[seg].y+(pts[seg+1].y-pts[seg].y)*segT };
  };

  return (
    <div style={{background:C.bg,borderRadius:10,overflow:"hidden",border:`1px solid ${C.border}`,position:"relative"}}>
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} width="100%" style={{display:"block"}}>
        <defs>
          <radialGradient id="bg1" cx="40%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#0F1E35"/>
            <stop offset="100%" stopColor="#060A12"/>
          </radialGradient>
          <filter id="glow"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="glow2"><feGaussianBlur stdDeviation="1.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <rect width={MAP_W} height={MAP_H} fill="url(#bg1)"/>

        {/* Land masses */}
        {/* W-Europe */}
        <path d="M220,100 Q260,90 300,95 Q340,98 380,106 Q420,114 450,122 Q480,130 490,148 Q495,162 485,175 Q475,185 460,188 Q440,192 420,202 Q400,210 390,222 Q380,234 375,248 Q360,258 345,252 Q330,248 310,242 Q290,236 270,228 Q250,220 240,210 Q230,200 225,185 Q220,170 218,155 Q216,138 220,122 Q222,110 220,100Z" fill="#0D1E2E" opacity={0.9}/>
        {/* Iberia */}
        <path d="M188,168 Q210,163 225,173 Q235,185 230,200 Q225,215 210,220 Q195,222 183,212 Q173,202 176,186 Q179,173 188,168Z" fill="#0D1E2E" opacity={0.8}/>
        {/* UK */}
        <path d="M212,72 Q224,66 230,78 Q233,90 224,99 Q215,104 210,96 Q205,87 212,72Z" fill="#0D1E2E" opacity={0.7}/>
        {/* Scandinavia */}
        <path d="M280,38 Q300,30 316,42 Q322,54 310,66 Q296,74 284,68 Q272,62 276,48 Q278,42 280,38Z" fill="#0D1E2E" opacity={0.7}/>
        {/* N-Africa */}
        <path d="M160,298 Q220,288 280,286 Q340,284 400,287 Q460,290 510,295 Q545,300 565,316 Q570,332 558,348 Q530,362 480,367 Q430,370 380,367 Q320,362 260,357 Q200,352 160,342 Q140,332 145,318 Q148,306 160,298Z" fill="#0C1C1A" opacity={0.9}/>
        {/* Middle East */}
        <path d="M478,252 Q520,242 555,248 Q590,254 612,275 Q628,293 622,315 Q616,334 598,344 Q578,352 558,349 Q538,346 518,334 Q498,322 486,308 Q474,294 474,275 Q474,262 478,252Z" fill="#0C1C1A" opacity={0.85}/>
        {/* Turkey */}
        <path d="M398,202 Q440,196 478,205 Q508,214 512,230 Q514,244 498,250 Q475,256 448,250 Q423,244 406,232 Q393,220 398,202Z" fill="#0D1E2E" opacity={0.85}/>
        {/* Egypt */}
        <path d="M428,318 Q462,312 482,318 Q498,324 500,342 Q500,360 480,367 Q458,372 436,367 Q415,360 413,343 Q410,326 428,318Z" fill="#0C1C1A" opacity={0.9}/>
        {/* India */}
        <path d="M604,268 Q636,262 654,278 Q666,294 660,318 Q654,340 636,352 Q616,360 600,348 Q584,334 584,314 Q584,292 604,268Z" fill="#0C1C1A" opacity={0.85}/>
        {/* SE Asia / Malaysia */}
        <path d="M700,330 Q726,322 744,334 Q752,348 740,362 Q724,372 706,366 Q690,358 692,344 Q694,334 700,330Z" fill="#0C1C1A" opacity={0.8}/>
        {/* Japan */}
        <path d="M794,198 Q814,192 824,206 Q830,220 820,232 Q808,240 796,234 Q784,226 786,212 Q787,204 794,198Z" fill="#0C1C1A" opacity={0.8}/>
        {/* China coast */}
        <path d="M746,220 Q780,214 800,228 Q812,242 806,258 Q796,270 778,268 Q756,264 746,250 Q738,238 746,220Z" fill="#0C1C1A" opacity={0.8}/>
        {/* Americas - N */}
        <path d="M30,128 Q62,120 88,134 Q104,148 98,168 Q90,186 70,192 Q48,196 34,182 Q20,166 22,148 Q24,136 30,128Z" fill="#0D1E2E" opacity={0.8}/>
        {/* Americas - S */}
        <path d="M88,308 Q120,300 138,318 Q150,334 144,358 Q136,380 116,388 Q94,392 80,376 Q64,358 66,336 Q68,316 88,308Z" fill="#0D1E2E" opacity={0.8}/>

        {/* Geo tension heat */}
        {geoTension > 0.1 && <>
          <ellipse cx={490} cy={290} rx={130} ry={75} fill={C.red} opacity={geoTension/100*0.12}/>
          <ellipse cx={432} cy={345} rx={65} ry={45} fill={C.red} opacity={geoTension/100*0.09}/>
        </>}

        {/* Grid */}
        {[80,155,230,305,380,455].map(y=>(<line key={y} x1={0} y1={y} x2={MAP_W} y2={y} stroke="#162030" strokeWidth={0.4}/>))}
        {[80,180,280,380,480,580,680,780,880].map(x=>(<line key={x} x1={x} y1={0} x2={x} y2={MAP_H} stroke="#162030" strokeWidth={0.4}/>))}

        {/* Country labels */}
        {[["BELGIUM",272,126],["GERMANY",338,132],["SLOVENIA",374,196],["TURKEY",456,226],["EGYPT",448,360],["N.AFRICA",300,320],["UAE",556,320],["INDIA",630,320],["S.E. ASIA",718,380],["JAPAN",808,248],["CHINA",774,268],["N. AMERICA",65,160],["S. AMERICA",110,360]].map(([l,x,y])=>(
          <text key={l} x={x} y={y} fill="#1E3040" fontSize="8" fontFamily={F.mono} textAnchor="middle" letterSpacing="1.2">{l}</text>
        ))}

        {/* Sea labels */}
        {[["NORTH SEA",268,80],["MEDITERRANEAN",360,285],["RED SEA",510,368],["INDIAN OCEAN",660,420],["ATLANTIC",160,230],["PACIFIC",860,340]].map(([l,x,y])=>(
          <text key={l} x={x} y={y} fill="#122030" fontSize="7" fontFamily={F.mono} textAnchor="middle" fontStyle="italic">{l}</text>
        ))}

        {/* Routes */}
        {ROUTES.map(r => {
          const isActive = activeRoutes.includes(r.id);
          const isDisrupted = disruptedRoutes.includes(r.id);
          const isExport = r.optional;
          if (isExport && !exportRoutes.includes(r.id)) return null;
          const pts = r.via;
          const d = pts.map((p,i)=>`${i===0?"M":"L"}${p.x},${p.y}`).join(" ");
          const col = isDisrupted ? C.red : r.color;
          const speeds = {hops:0.22,kegs:0.45,bottles:0.7};
          const sp = speeds[r.id] || 0.12;
          const prog = (t * sp) % 1;
          const pos = pts.length>1 ? getLerp(pts, prog) : null;
          return (
            <g key={r.id}>
              <path d={d} fill="none" stroke={col} strokeWidth={isDisrupted?6:4} opacity={isDisrupted?0.18:0.07} strokeLinecap="round"/>
              <path d={d} fill="none" stroke={col} strokeWidth={isDisrupted?1.5:1.2} strokeDasharray={isDisrupted?"5,4":"none"} opacity={isDisrupted?0.9:0.6} strokeLinecap="round"/>
              {isActive && !isDisrupted && pos && (
                <g>
                  <circle cx={pos.x} cy={pos.y} r={4.5} fill={col} opacity={0.2}/>
                  <circle cx={pos.x} cy={pos.y} r={2.5} fill={col} opacity={0.95}/>
                </g>
              )}
              {isDisrupted && (() => {
                const mid = getLerp(pts, 0.5);
                const pulse = (Math.sin(t*Math.PI*8)+1)/2;
                return <circle cx={mid.x} cy={mid.y} r={5+pulse*5} fill={C.red} opacity={0.15+pulse*0.2}/>;
              })()}
            </g>
          );
        })}

        {/* Cities */}
        {Object.values(CITIES).map(city => {
          const isSel = selectedCity===city.id;
          const isFlash = flashCities.includes(city.id);
          const pulse = (Math.sin(t*Math.PI*6)+1)/2;
          const r = city.role==="brewery" ? 9 : city.role==="buyer"||city.role==="hub" ? 7 : 5.5;
          return (
            <g key={city.id} style={{cursor:"pointer"}} onClick={()=>onSelectCity(isSel?null:city.id)}>
              {isFlash && <circle cx={city.x} cy={city.y} r={r+10+pulse*8} fill={C.red} opacity={0.12+pulse*0.1}/>}
              {isSel && <circle cx={city.x} cy={city.y} r={r+8} fill="none" stroke={C.blue} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.85}/>}
              <circle cx={city.x} cy={city.y} r={r+9} fill={isFlash?C.red:city.color} opacity={0.07}/>
              <circle cx={city.x} cy={city.y} r={r} fill={isFlash?C.red:city.color} opacity={0.92} filter="url(#glow2)"/>
              <text x={city.x} y={city.y+1} textAnchor="middle" fontSize={city.role==="brewery"?10:8} dominantBaseline="middle">{city.icon}</text>
              <text x={city.x} y={city.y-(r+6)} textAnchor="middle" fill={isSel?C.blue:city.color} fontSize={city.role==="brewery"?"9":"7.5"} fontFamily={F.mono} fontWeight="600">{city.name}</text>
              {(city.role==="buyer"||city.role==="hub") && exportRoutes.some(er=>er.includes(city.id.replace("export_",""))) && (
                <text x={city.x} y={city.y+(r+14)} textAnchor="middle" fill={city.color} fontSize="6.5" fontFamily={F.mono} opacity={0.9}>ACTIVE</text>
              )}
            </g>
          );
        })}

        {/* Legend */}
        <rect x={8} y={MAP_H-70} width={148} height={64} rx={4} fill="#050810" opacity={0.9}/>
        {[{c:C.hopGreen,l:"Hops"},{c:C.kegBlue,l:"Kegs"},{c:C.bottleAmber,l:"Bottles"},{c:C.yellow,l:"Export (EU/ME)"},{c:C.cyan,l:"Export (Asia/Americas)"},{c:C.red,l:"Disrupted"}].map(({c,l},i)=>(
          <g key={l} transform={`translate(14,${MAP_H-62+i*10})`}>
            <line x1={0} y1={4} x2={14} y2={4} stroke={c} strokeWidth={2}/>
            <text x={18} y={8} fill={C.textDim} fontSize="7.5" fontFamily={F.mono}>{l}</text>
          </g>
        ))}

        {geoTension > 30 && (
          <g transform={`translate(${MAP_W-112},8)`}>
            <rect width={106} height={24} rx={4} fill="#150808" opacity={0.9}/>
            <text x={6} y={10} fill={C.red} fontSize="7" fontFamily={F.mono}>⚠ GEO TENSION</text>
            <rect x={6} y={14} width={90} height={5} rx={2} fill="#300A0A"/>
            <rect x={6} y={14} width={90*geoTension/100} height={5} rx={2} fill={C.red} opacity={0.8}/>
          </g>
        )}
      </svg>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MONTE CARLO PREVIEW (crisis option)
═══════════════════════════════════════════════════════════ */
function MCPreview({ budget, z, option, onClose }) {
  const result = useMemo(()=>runMonteCarlo(budget,z,option.cost||0,option.zDelta||0,12,80),[option.id]);
  const W=310,H=130,p={t:10,r:10,b:24,l:44};
  const iW=W-p.l-p.r, iH=H-p.t-p.b;
  const data=result.bandData;
  const allVals=data.flatMap(d=>[d.p5,d.p95]);
  const minY=Math.min(...allVals,0),maxY=Math.max(...allVals,budget*1.1);
  const scX=i=>(i/(data.length-1))*iW;
  const scY=v=>iH-cl((v-minY)/(maxY-minY),0,1)*iH;
  const poly=(lo,hi)=>[...data.map((d,i)=>`${scX(i)},${scY(d[hi])}`), ...data.slice().reverse().map((d,i)=>`${scX(data.length-1-i)},${scY(d[lo])}`)].join(" ");
  const line=k=>data.map((d,i)=>`${i===0?"M":"L"}${scX(i)},${scY(d[k])}`).join(" ");
  const bc = result.pBankrupt > 0.4 ? C.red : result.pBankrupt > 0.2 ? C.amber : C.green;
  return (
    <div style={{background:C.panel2,border:`1px solid ${C.borderHi}`,borderRadius:10,padding:12,marginTop:8}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
        <div style={{fontFamily:F.ui,fontSize:11,fontWeight:700,color:C.textBright}}>📊 Monte Carlo — 80 Runs</div>
        <button onClick={onClose} style={{background:"none",border:"none",color:C.textDim,cursor:"pointer",fontSize:12}}>✕</button>
      </div>
      <div style={{display:"flex",gap:10,marginBottom:8}}>
        {[{l:"Bankrupt Risk",v:`${(result.pBankrupt*100).toFixed(0)}%`,c:bc},{l:"VaR 5th%",v:`$${Math.round(result.var95/1000)}k`,c:C.amber},{l:"Median",v:`$${Math.round(result.median/1000)}k`,c:C.green}].map(x=>(
          <div key={x.l} style={{flex:1,background:C.panel,borderRadius:6,padding:"6px",textAlign:"center"}}>
            <div style={{fontFamily:F.mono,fontSize:15,color:x.c,fontWeight:700}}>{x.v}</div>
            <div style={{fontSize:8,color:C.textDim,marginTop:1}}>{x.l}</div>
          </div>
        ))}
      </div>
      <svg width={W} height={H}>
        <g transform={`translate(${p.l},${p.t})`}>
          {[0,budget*0.5,budget].map((v,i)=>(<g key={i}><line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.7}/><text x={-3} y={scY(v)+4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>${Math.round(v/1000)}k</text></g>))}
          <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.7}/>
          <polygon points={poly("p5","p95")} fill={C.blue} fillOpacity={0.07}/>
          <polygon points={poly("p25","p75")} fill={C.blue} fillOpacity={0.14}/>
          <path d={line("p50")} fill="none" stroke={C.blue} strokeWidth={2}/>
        </g>
      </svg>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   CRISIS CARD
═══════════════════════════════════════════════════════════ */
function CrisisCard({ crisis, onDecision, budget, z }) {
  const [chosen,setChosen]=useState(null);
  const [mcOpt,setMcOpt]=useState(null);
  const [hov,setHov]=useState(null);
  const col=crisis.color||C.red;
  if (chosen) {
    const opt = crisis.options.find(o=>o.id===chosen);
    return (
      <div style={{background:C.panel2,border:`2px solid ${C.green}`,borderRadius:12,padding:"14px 16px"}}>
        <div style={{display:"flex",gap:10,alignItems:"flex-start"}}>
          <span style={{fontSize:22}}>✅</span>
          <div>
            <div style={{fontFamily:F.ui,fontSize:13,fontWeight:700,color:C.green,marginBottom:4}}>Crisis Resolved</div>
            <div style={{fontFamily:F.ui,fontSize:12,color:C.text,lineHeight:1.55}}>{opt?.outcome}</div>
            <div style={{display:"flex",gap:8,marginTop:8}}>
              <span style={{fontSize:11,fontFamily:F.mono,color:opt?.cost>0?C.red:C.green,background:C.panel,padding:"2px 8px",borderRadius:4}}>{opt?.cost>0?"−":"+"} ${Math.abs(opt?.cost||0).toLocaleString()}</span>
              <span style={{fontSize:11,fontFamily:F.mono,color:opt?.zDelta>=0?C.green:C.red,background:C.panel,padding:"2px 8px",borderRadius:4}}>ζ {opt?.zDelta>=0?"+":""}{opt?.zDelta?.toFixed(1)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div style={{background:C.panel2,border:`2px solid ${col}`,borderRadius:12,overflow:"hidden",boxShadow:`0 6px 28px ${col}20`,animation:"crisisIn 0.4s cubic-bezier(.34,1.56,.64,1)"}}>
      <div style={{background:`linear-gradient(135deg,${col}22,${col}0a)`,borderBottom:`1px solid ${col}44`,padding:"12px 16px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{display:"flex",gap:10,alignItems:"center"}}>
          <span style={{fontSize:24}}>{crisis.icon}</span>
          <div>
            <div style={{fontFamily:F.ui,fontSize:14,fontWeight:700,color:C.textBright}}>{crisis.title}</div>
            <div style={{fontSize:9,fontFamily:F.mono,color:col,letterSpacing:1}}>{crisis.type?.toUpperCase()} · ⏸ PAUSED</div>
          </div>
        </div>
        <div style={{fontSize:10,fontFamily:F.mono,color:col,animation:"blink 1.5s infinite"}}>● AWAITING DECISION</div>
      </div>
      <div style={{padding:"12px 16px 0"}}>
        <p style={{fontFamily:F.ui,fontSize:12,color:C.text,lineHeight:1.65,margin:0}}>{crisis.story}</p>
        <div style={{marginTop:9,background:`${col}12`,border:`1px solid ${col}30`,borderRadius:6,padding:"6px 10px"}}>
          <span style={{fontSize:11,fontFamily:F.mono,color:col}}>⚡ {crisis.consequence}</span>
        </div>
      </div>
      <div style={{padding:"10px 16px 14px",display:"flex",flexDirection:"column",gap:6}}>
        <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,letterSpacing:1,marginBottom:2}}>RESPONSE OPTIONS:</div>
        {crisis.options.map(opt=>(
          <div key={opt.id}>
            <button onClick={()=>{setChosen(opt.id);onDecision(opt);}} onMouseEnter={()=>setHov(opt.id)} onMouseLeave={()=>setHov(null)}
              style={{background:hov===opt.id?C.panel2:C.panel,border:`1.5px solid ${hov===opt.id?C.borderHi:C.border}`,borderRadius:8,padding:"9px 12px",cursor:"pointer",textAlign:"left",transition:"all 0.12s",width:"100%",transform:hov===opt.id?"translateX(2px)":"none"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                <div style={{display:"flex",gap:8,flex:1}}>
                  <span style={{fontSize:18}}>{opt.icon}</span>
                  <div>
                    <div style={{fontFamily:F.ui,fontSize:12,fontWeight:700,color:C.textBright}}>{opt.label}</div>
                    <div style={{fontFamily:F.ui,fontSize:11,color:C.textDim,lineHeight:1.4}}>{opt.desc}</div>
                  </div>
                </div>
                <div style={{marginLeft:10,textAlign:"right",flexShrink:0}}>
                  <div style={{fontSize:12,fontFamily:F.mono,color:opt.cost===0?C.textDim:C.red,fontWeight:700}}>{opt.cost===0?"Free":`−$${opt.cost.toLocaleString()}`}</div>
                  <div style={{fontSize:10,fontFamily:F.mono,color:opt.zDelta>=0?C.green:C.red}}>ζ {opt.zDelta>=0?"+":""}{opt.zDelta.toFixed(1)}</div>
                </div>
              </div>
            </button>
            <button onClick={()=>setMcOpt(mcOpt?.id===opt.id?null:opt)} style={{marginTop:2,background:"transparent",border:"none",color:C.blue,fontFamily:F.mono,fontSize:10,cursor:"pointer",padding:"0 4px"}}>
              {mcOpt?.id===opt.id?"▲ hide":"📊 simulate →"}
            </button>
            {mcOpt?.id===opt.id && <MCPreview budget={budget} z={z} option={opt} onClose={()=>setMcOpt(null)}/>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   RANDOM EVENT CARD
═══════════════════════════════════════════════════════════ */
function RandomEventCard({ event, onAccept, onDecline }) {
  return (
    <div style={{background:C.panel2,border:`2px solid ${event.color}`,borderRadius:11,padding:"13px 15px",animation:"crisisIn 0.4s cubic-bezier(.34,1.56,.64,1)",marginBottom:7}}>
      <div style={{display:"flex",gap:10,alignItems:"flex-start",marginBottom:9}}>
        <span style={{fontSize:22}}>{event.icon}</span>
        <div style={{flex:1}}>
          <div style={{fontFamily:F.ui,fontSize:13,fontWeight:700,color:C.textBright,marginBottom:2}}>{event.title}</div>
          <div style={{fontFamily:F.ui,fontSize:12,color:C.text,lineHeight:1.55}}>{event.desc}</div>
          {event.type==="opportunity" && (
            <div style={{marginTop:6,display:"flex",gap:5,flexWrap:"wrap"}}>
              {event.effect.revenue&&<span style={{fontSize:10,fontFamily:F.mono,color:C.green,background:C.greenDim,padding:"2px 6px",borderRadius:3}}>+${event.effect.revenue.toLocaleString()}/wk</span>}
              {event.effect.cost&&<span style={{fontSize:10,fontFamily:F.mono,color:C.red,background:C.redDim,padding:"2px 6px",borderRadius:3}}>−${event.effect.cost.toLocaleString()}</span>}
              <span style={{fontSize:10,fontFamily:F.mono,color:event.effect.zDelta>=0?C.green:C.red,background:C.panel,padding:"2px 6px",borderRadius:3}}>ζ {event.effect.zDelta>=0?"+":""}{event.effect.zDelta.toFixed(2)}</span>
            </div>
          )}
        </div>
      </div>
      {event.type==="opportunity" ? (
        <div style={{display:"flex",gap:7}}>
          <button onClick={()=>onAccept(event)} style={{flex:1,background:C.green,color:"#fff",border:"none",padding:"8px",borderRadius:7,fontFamily:F.ui,fontSize:12,fontWeight:700,cursor:"pointer"}}>✓ Accept</button>
          <button onClick={()=>onDecline(event)} style={{flex:1,background:C.panel,color:C.textDim,border:`1px solid ${C.border}`,padding:"8px",borderRadius:7,fontFamily:F.ui,fontSize:12,cursor:"pointer"}}>✕ Decline</button>
        </div>
      ) : (
        <button onClick={()=>onDecline(event)} style={{width:"100%",background:C.panel,color:C.textDim,border:`1px solid ${C.border}`,padding:"7px",borderRadius:7,fontFamily:F.ui,fontSize:12,cursor:"pointer"}}>Acknowledge ↵</button>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   NEWS TICKER
═══════════════════════════════════════════════════════════ */
function NewsTicker({ items }) {
  const [idx,setIdx]=useState(0);
  const [fade,setFade]=useState(true);
  useEffect(()=>{
    const id=setInterval(()=>{ setFade(false); setTimeout(()=>{setIdx(i=>(i+1)%items.length);setFade(true);},400); },4000);
    return()=>clearInterval(id);
  },[items]);
  return (
    <div style={{background:C.panel2,borderBottom:`1px solid ${C.border}`,padding:"5px 20px",display:"flex",alignItems:"center",gap:12,overflow:"hidden"}}>
      <div style={{fontSize:9,fontFamily:F.mono,color:C.blue,letterSpacing:2,flexShrink:0,fontWeight:700}}>LIVE</div>
      <div style={{width:1,height:12,background:C.border}}/>
      <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,transition:"opacity 0.4s",opacity:fade?1:0,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>{items[idx]}</div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   END SCREEN
═══════════════════════════════════════════════════════════ */
function EndScreen({ z, budget, decisions, level, onRestart, onNextLevel, onMenu }) {
  const win=z>=1.23&&budget>0;
  const rapiRaw=budget>0?(budget/level.budget)*Math.log(Math.max(0.01,z)):0;
  const grade=rapiRaw>0.6?"A":rapiRaw>0.35?"B":rapiRaw>0.15?"C":"D";
  const gc=rapiRaw>0.6?C.green:rapiRaw>0.35?C.amber:rapiRaw>0.15?C.orange:C.red;
  return (
    <div style={{position:"fixed",inset:0,zIndex:900,background:"rgba(0,0,0,0.92)",backdropFilter:"blur(6px)",display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{background:C.panel,border:`2px solid ${win?C.green:C.red}`,borderRadius:18,padding:"36px 42px",maxWidth:520,width:"92%",textAlign:"center",boxShadow:`0 32px 100px rgba(0,0,0,0.6)`,animation:"popIn 0.4s cubic-bezier(.34,1.56,.64,1)"}}>
        <div style={{fontSize:56,marginBottom:10}}>{win?"🏆":"💸"}</div>
        <h1 style={{fontFamily:F.display,fontSize:24,color:win?C.green:C.red,margin:"0 0 8px"}}>{win?`Level ${level.id} Complete!`:"Brewery Bankrupt"}</h1>
        <div style={{fontFamily:F.mono,fontSize:10,color:level.color,letterSpacing:2,marginBottom:12}}>{level.name.toUpperCase()}</div>
        <p style={{fontFamily:F.ui,fontSize:13,color:C.textDim,lineHeight:1.75,margin:"0 0 24px"}}>{win?`${level.weeks} weeks, ${decisions} crises resolved on ${level.name}.`:"Z-Score fell below 1.23. The bank called in the loans."}</p>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:24}}>
          {[{l:"Final ζ",v:`${z.toFixed(2)}`,c:zSt(z).c},{l:"Cash Left",v:`$${Math.round(budget/1000)}k`,c:budget>level.budget*0.5?C.green:C.amber},{l:"Grade",v:grade,c:gc}].map(x=>(
            <div key={x.l} style={{background:C.panel2,borderRadius:9,padding:"12px 8px"}}>
              <div style={{fontFamily:F.display,fontSize:26,color:x.c,fontWeight:700}}>{x.v}</div>
              <div style={{fontFamily:F.mono,fontSize:9,color:C.textDim,marginTop:3}}>{x.l}</div>
            </div>
          ))}
        </div>
        <div style={{display:"flex",gap:10,justifyContent:"center",flexWrap:"wrap"}}>
          <button onClick={onRestart} style={{background:C.panel2,color:C.text,border:`1px solid ${C.borderHi}`,padding:"9px 20px",borderRadius:8,fontFamily:F.ui,fontSize:13,cursor:"pointer",fontWeight:700}}>↺ Retry</button>
          {win&&level.id<4&&<button onClick={()=>onNextLevel(level.id+1)} style={{background:C.green,color:"#fff",border:"none",padding:"9px 20px",borderRadius:8,fontFamily:F.ui,fontSize:13,cursor:"pointer",fontWeight:700}}>Next Level →</button>}
          <button onClick={onMenu} style={{background:"transparent",color:C.textDim,border:`1px solid ${C.border}`,padding:"9px 14px",borderRadius:8,fontFamily:F.ui,fontSize:12,cursor:"pointer"}}>Level Select</button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   LEVEL SELECT
═══════════════════════════════════════════════════════════ */
function LevelSelect({onSelect}) {
  const [hov,setHov]=useState(null);
  return (
    <div style={{minHeight:"100vh",background:C.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"40px 24px",fontFamily:F.ui}}>
      <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}} *{box-sizing:border-box;}body{margin:0;}`}</style>
      <div style={{textAlign:"center",marginBottom:36,animation:"fadeUp 0.5s ease"}}>
        <div style={{fontSize:44,marginBottom:8}}>⚗</div>
        <h1 style={{fontFamily:F.display,fontSize:30,color:C.textBright,margin:"0 0 6px",fontWeight:700}}>Stormcrow Brewery</h1>
        <p style={{fontFamily:F.mono,fontSize:11,color:C.textDim,letterSpacing:2,margin:0}}>GLOBAL SUPPLY CHAIN WAR ROOM · MBA EDITION</p>
        <div style={{marginTop:10,display:"flex",gap:8,justifyContent:"center",flexWrap:"wrap"}}>
          {["🗺️ Global Routes","🎛️ Strategy Simulator","🚨 Emergency Levers","🌏 Asia + Americas"].map(t=>(
            <span key={t} style={{fontSize:10,fontFamily:F.mono,color:C.textDim,background:C.panel2,border:`1px solid ${C.border}`,padding:"3px 8px",borderRadius:4}}>{t}</span>
          ))}
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:14,maxWidth:720,width:"100%"}}>
        {LEVELS.map((lv,i)=>(
          <button key={lv.id} onClick={()=>onSelect(lv)} onMouseEnter={()=>setHov(lv.id)} onMouseLeave={()=>setHov(null)}
            style={{background:hov===lv.id?C.panel2:C.panel,border:`1.5px solid ${hov===lv.id?lv.color:C.border}`,borderRadius:13,padding:"18px 20px",cursor:"pointer",textAlign:"left",transition:"all 0.16s",transform:hov===lv.id?"translateY(-2px)":"none",boxShadow:hov===lv.id?`0 8px 28px ${lv.color}28`:"0 2px 8px rgba(0,0,0,0.3)",animation:`fadeUp ${0.3+i*0.07}s ease`}}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:9}}>
              <span style={{fontSize:24}}>{lv.emoji}</span>
              <div>
                <div style={{fontFamily:F.display,fontSize:14,fontWeight:700,color:C.textBright}}>{lv.name}</div>
                <div style={{fontSize:9,fontFamily:F.mono,color:lv.color,letterSpacing:1}}>{lv.sub.toUpperCase()}</div>
              </div>
            </div>
            <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
              {[`💰 $${lv.budget/1000}k`,`📅 ${lv.weeks}wk`,`🔥 ${LEVEL_SCHEDULE[lv.id].length} crises`,`🎲 ×${lv.maxSimulEvents} events`].map(t=>(
                <span key={t} style={{fontSize:9,fontFamily:F.mono,color:C.textDim,background:C.bg,padding:"2px 6px",borderRadius:3}}>{t}</span>
              ))}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN GAME
═══════════════════════════════════════════════════════════ */
function Game({ level, onMenu, onNextLevel }) {
  const [week, setWeek] = useState(1);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [z, setZ] = useState(2.4);
  const [budget, setBudget] = useState(level.budget);
  const [resolved, setResolved] = useState({});
  const [chosenOpts, setChosenOpts] = useState({});
  const [unlocked, setUnlocked] = useState([]);
  const [decisions, setDecisions] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [selectedCity, setSelectedCity] = useState(null);
  const [flashCities, setFlashCities] = useState([]);
  const [disruptedRoutes, setDisruptedRoutes] = useState([]);
  const [exportRoutes, setExportRoutes] = useState([]);
  const [geoTension, setGeoTension] = useState(level.id * 15);
  const [randomEvents, setRandomEvents] = useState([]);
  const [dismissedEvents, setDismissedEvents] = useState(new Set());
  const [newsItems] = useState(() => [...NEWS_POOL].sort(()=>Math.random()-0.5).slice(0,12));
  const [showSimulator, setShowSimulator] = useState(false);
  const [weeklyRevenue, setWeeklyRevenue] = useState(38000);
  const [morale, setMorale] = useState(75);
  const [currentStrategy, setCurrentStrategy] = useState("balanced");
  const [usedLevers, setUsedLevers] = useState([]);
  const [strategyLog, setStrategyLog] = useState([]);

  const schedule = LEVEL_SCHEDULE[level.id];
  const activeCrisisEntry = schedule.find(c=>c.w===week&&!resolved[c.id]);
  const activeCrisis = activeCrisisEntry ? CRISES[activeCrisisEntry.id] : null;

  const inventory = useMemo(()=>({
    hops: cl(Math.round(level.budget/120 - (week-1)*55 + (disruptedRoutes.includes("hops")?-220:0)), 20, 1200),
    kegs: cl(Math.round(340-(week-1)*15+(disruptedRoutes.includes("kegs")?-80:0)),10,400),
    bottles: cl(Math.round(9200-(week-1)*320+(disruptedRoutes.includes("bottles")?-2500:0)),800,12000),
  }),[week,disruptedRoutes,level.budget]);

  // Auto-pause on scripted crisis
  useEffect(()=>{
    if (activeCrisis && !resolved[activeCrisis.id]) {
      setRunning(false); setPaused(true);
      if (activeCrisis.affectedCity) { setFlashCities([activeCrisis.affectedCity]); setSelectedCity(activeCrisis.affectedCity); }
      if (activeCrisis.affectedRoute) setDisruptedRoutes(prev=>[...new Set([...prev,activeCrisis.affectedRoute])]);
    }
  },[week, activeCrisis?.id]);

  // Random events engine
  useEffect(()=>{
    if (!running || paused) return;
    if (Math.random() < level.eventRate / 10) {
      const available = RANDOM_EVENTS.filter(e=>!dismissedEvents.has(e.id));
      const pick = available[Math.floor(Math.random()*available.length)];
      if (pick && randomEvents.length < level.maxSimulEvents) {
        setRandomEvents(prev=>[...prev.filter(e=>e.id!==pick.id), pick]);
        setRunning(false); setPaused(true);
        if (pick.id.includes("suez")||pick.id.includes("istanbul")||pick.id.includes("beirut")||pick.id.includes("south_china")) {
          setGeoTension(t=>cl(t+15,0,100));
        }
        const newHeadline = `📡 BREAKING: ${pick.title} — logistics impact on Stormcrow operations`;
        setNewsItems && newsItems.unshift(newHeadline);
      }
    }
  },[week,running]);

  // Sim tick
  useEffect(()=>{
    if (!running || paused || gameOver) return;
    const id=setInterval(()=>{
      setWeek(w=>{ if(w>=level.weeks){setRunning(false);return w;} return w+1; });
      setZ(prev=>{ const next=cl(prev+(Math.random()-0.515)*0.12,0.7,3.8); if(next<1.23){setRunning(false);setGameOver(true);} return next; });
      setBudget(prev=>cl(prev-2100+weeklyRevenue*0.7+(Math.random()-0.4)*3800,1000,999999));
      setMorale(m=>cl(m+(Math.random()-0.5)*4,20,100));
      setDisruptedRoutes(prev=>prev.filter(()=>Math.random()>0.18));
      setGeoTension(t=>cl(t+(Math.random()-0.6)*3,0,100));
    },3000);
    return()=>clearInterval(id);
  },[running,paused,gameOver,level,weeklyRevenue]);

  useEffect(()=>{ if(week>=level.weeks&&!running&&!gameOver) setGameOver(true); },[week,running,gameOver,level.weeks]);

  const handleCrisisDecision = useCallback((opt)=>{
    setBudget(b=>cl(b-opt.cost,0,999999));
    setZ(prev=>cl(prev+opt.zDelta,0.7,3.9));
    setResolved(r=>({...r,[activeCrisis.id]:true}));
    setChosenOpts(c=>({...c,[activeCrisis.id]:opt}));
    setDecisions(d=>d+1);
    setPaused(false); setFlashCities([]); setDisruptedRoutes([]);
    const unlockMap={hop_quarantine:"zScore",zythos:"fanChart",alps_closure:"density",eu_tariff:"zScore",cyber_attack:"density",singapore_customs:"zScore"};
    const panel=unlockMap[activeCrisis.id];
    if(panel&&!unlocked.includes(panel)) setUnlocked(prev=>[...prev,panel]);
  },[activeCrisis,unlocked]);

  const handleRandomAccept = useCallback((event)=>{
    setBudget(b=>cl(b-(event.effect.cost||0)+(event.effect.revenue||0),0,999999));
    setZ(prev=>cl(prev+(event.effect.zDelta||0),0.7,3.9));
    if(event.effect.routeUnlock) setExportRoutes(prev=>[...new Set([...prev,event.effect.routeUnlock])]);
    if(event.effect.revenue) setWeeklyRevenue(w=>w+(event.effect.revenue||0)*0.4);
    setRandomEvents(prev=>prev.filter(e=>e.id!==event.id));
    setDismissedEvents(prev=>new Set([...prev,event.id]));
    if(randomEvents.filter(e=>e.id!==event.id).length===0) setPaused(false);
  },[randomEvents]);

  const handleRandomDecline = useCallback((event)=>{
    if(event.effect.zDelta<0) setZ(prev=>cl(prev+(event.effect.zDelta||0),0.7,3.9));
    if(event.type!=="opportunity"&&event.effect.cost) setBudget(b=>cl(b-event.effect.cost,0,999999));
    if(event.effect.routeBlock) setDisruptedRoutes(prev=>[...new Set([...prev,event.effect.routeBlock])]);
    setRandomEvents(prev=>prev.filter(e=>e.id!==event.id));
    setDismissedEvents(prev=>new Set([...prev,event.id]));
    if(randomEvents.filter(e=>e.id!==event.id).length===0) setPaused(false);
  },[randomEvents]);

  const handleLever = useCallback((lev)=>{
    setBudget(b=>cl(b-lev.cost+(lev.revenueGain||0),0,999999));
    setZ(prev=>cl(prev+lev.zDelta,0.7,3.9));
    if(lev.moraleHit) setMorale(m=>cl(m-lev.moraleHit,0,100));
    if(lev.revenueLoss) setWeeklyRevenue(w=>Math.max(w-lev.revenueLoss,0));
    if(lev.revenueGain) setWeeklyRevenue(w=>w+lev.revenueGain*0.3);
    if(lev.oneTime) setUsedLevers(prev=>[...prev,lev.id]);
    // Levers can also clear disruptions
    if(lev.id==="air_freight"||lev.id==="dual_source") setDisruptedRoutes([]);
    setStrategyLog(prev=>[{week,action:`⚡ ${lev.label}`,...lev},...prev].slice(0,8));
  },[week]);

  const handleStrategyChange = useCallback((newStrat, cost)=>{
    setBudget(b=>cl(b-cost,0,999999));
    setCurrentStrategy(newStrat);
    setStrategyLog(prev=>[{week,action:`🔄 Switched to ${STRATEGIES.find(s=>s.id===newStrat)?.label}`},...prev].slice(0,8));
  },[week]);

  const rapiRaw=budget>0?(budget/level.budget)*Math.log(Math.max(0.01,z)):0;
  const grade=rapiRaw>0.6?"A":rapiRaw>0.35?"B":rapiRaw>0.15?"C":"D";
  const gradeColor=rapiRaw>0.6?C.green:rapiRaw>0.35?C.amber:rapiRaw>0.15?C.orange:C.red;
  const st=zSt(z);
  const completedCrises=schedule.filter(c=>resolved[c.id]).length;
  const allActiveRoutes=["hops","kegs","bottles"];
  const curStrat = STRATEGIES.find(s=>s.id===currentStrategy)||STRATEGIES[1];

  return (
    <div style={{background:C.bg,minHeight:"100vh",color:C.text,fontFamily:F.ui}}>
      <style>{`*{box-sizing:border-box;}body{margin:0;} @keyframes blink{0%,100%{opacity:1}50%{opacity:0.3}} @keyframes crisisIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}} @keyframes popIn{from{opacity:0;transform:scale(0.92)}to{opacity:1;transform:none}}`}</style>

      {gameOver && <EndScreen z={z} budget={budget} decisions={decisions} level={level} onRestart={()=>{setWeek(1);setRunning(false);setPaused(false);setZ(2.4);setBudget(level.budget);setResolved({});setChosenOpts({});setUnlocked([]);setDecisions(0);setGameOver(false);setFlashCities([]);setDisruptedRoutes([]);setExportRoutes([]);setRandomEvents([]);setDismissedEvents(new Set());setGeoTension(level.id*15);setCurrentStrategy("balanced");setUsedLevers([]);setStrategyLog([]);setWeeklyRevenue(38000);setMorale(75);}} onNextLevel={onNextLevel} onMenu={onMenu}/>}

      {showSimulator && <StrategySimulator budget={budget} z={z} onClose={()=>setShowSimulator(false)} currentStrategy={currentStrategy} onStrategyChange={(s,c)=>{handleStrategyChange(s,c);setShowSimulator(false);}} usedLevers={usedLevers} onLever={(l)=>{handleLever(l);}} morale={morale}/>}

      {/* Header */}
      <div style={{background:C.panel,borderBottom:`1px solid ${C.border}`,padding:"8px 18px",display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap"}}>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <button onClick={onMenu} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"4px 10px",borderRadius:5,fontFamily:F.mono,fontSize:10,cursor:"pointer"}}>← Menu</button>
          <div>
            <div style={{fontFamily:F.display,fontSize:16,fontWeight:700,color:C.textBright}}>⚗ Stormcrow War Room</div>
            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5}}>{level.emoji} {level.name.toUpperCase()}</div>
          </div>
        </div>
        <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
          <div style={{background:st.bg,border:`1px solid ${st.c}44`,borderRadius:18,padding:"4px 11px",fontFamily:F.mono,fontSize:11,color:st.c,fontWeight:700}}>ζ {z.toFixed(2)} · {st.l}</div>
          <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:18,padding:"4px 11px",fontFamily:F.mono,fontSize:11,color:budget<level.budget*0.3?C.red:C.green}}>💰 ${Math.round(budget/1000)}k</div>
          <div style={{background:`${curStrat.color}18`,border:`1px solid ${curStrat.color}44`,borderRadius:18,padding:"4px 11px",fontFamily:F.mono,fontSize:10,color:curStrat.color}}>{curStrat.icon} {curStrat.label}</div>
          {paused&&<div style={{background:C.redDim,border:`1px solid ${C.red}44`,borderRadius:18,padding:"4px 11px",fontFamily:F.mono,fontSize:10,color:C.red,animation:"blink 1.5s infinite"}}>⏸ PAUSED</div>}
          <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:18,padding:"4px 11px",fontFamily:F.mono,fontSize:10,color:C.textDim}}>Wk {week}/{level.weeks}</div>
        </div>
        <div style={{display:"flex",gap:7}}>
          <button onClick={()=>setShowSimulator(true)} style={{background:`${C.purple}20`,border:`1px solid ${C.purple}60`,color:C.purple,padding:"6px 14px",borderRadius:7,fontFamily:F.ui,fontSize:12,cursor:"pointer",fontWeight:700}}>🎛️ Simulator</button>
          <button onClick={()=>{if(!paused)setRunning(r=>!r);}} disabled={paused||gameOver||week>=level.weeks}
            style={{background:running?C.redDim:C.blueD,color:running?C.red:C.textBright,border:`1px solid ${running?C.red:C.blue}`,padding:"6px 16px",borderRadius:7,fontFamily:F.ui,fontSize:12,cursor:"pointer",fontWeight:700,opacity:paused?0.4:1,transition:"all 0.2s"}}>
            {running?"⏸ Pause":"▶ Run Sim"}
          </button>
        </div>
      </div>

      {/* Progress */}
      <div style={{height:3,background:C.panel}}>
        <div style={{height:"100%",width:`${(week/level.weeks)*100}%`,background:`linear-gradient(90deg,${C.blue},${C.teal})`,transition:"width 0.8s ease"}}/>
      </div>

      <NewsTicker items={newsItems}/>

      {paused && (activeCrisis||randomEvents.length>0) && (
        <div style={{background:`linear-gradient(90deg,${C.redDim},transparent)`,borderBottom:`1px solid ${C.red}44`,padding:"7px 22px",display:"flex",alignItems:"center",gap:10}}>
          <span style={{fontSize:14,animation:"blink 1s infinite"}}>⏸</span>
          <span style={{fontFamily:F.mono,fontSize:10,color:C.red,letterSpacing:0.8}}>
            SIMULATION PAUSED — {randomEvents.length>0?`${randomEvents.length} event${randomEvents.length>1?"s":""} awaiting response`:activeCrisis?.title.toUpperCase()} — Resolve to continue
          </span>
          <button onClick={()=>setShowSimulator(true)} style={{marginLeft:"auto",background:`${C.purple}20`,border:`1px solid ${C.purple}50`,color:C.purple,padding:"4px 12px",borderRadius:5,fontFamily:F.mono,fontSize:10,cursor:"pointer"}}>🎛️ Open Simulator</button>
        </div>
      )}

      {/* Main layout */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 400px",gap:0,height:"calc(100vh - 108px)",overflow:"hidden"}}>

        {/* LEFT: Map + KPIs */}
        <div style={{display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <div style={{padding:"10px 14px 6px",flex:"0 0 auto"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2}}>🗺️ GLOBAL SUPPLY CHAIN MAP</div>
              <div style={{display:"flex",gap:6}}>
                {exportRoutes.length>0&&<span style={{fontSize:9,fontFamily:F.mono,color:C.yellow,background:`${C.yellow}18`,padding:"2px 7px",borderRadius:4}}>📦 {exportRoutes.length} export route{exportRoutes.length>1?"s":""}</span>}
                {disruptedRoutes.length>0&&<span style={{fontSize:9,fontFamily:F.mono,color:C.red,background:C.redDim,padding:"2px 7px",borderRadius:4}}>⚠ {disruptedRoutes.length} disrupted</span>}
              </div>
            </div>
            <div style={{position:"relative"}}>
              <GeoMap activeRoutes={allActiveRoutes} disruptedRoutes={disruptedRoutes} selectedCity={selectedCity} onSelectCity={setSelectedCity} exportRoutes={exportRoutes} flashCities={flashCities} geoTension={geoTension}/>
            </div>
          </div>

          {/* KPIs */}
          <div style={{padding:"0 14px 10px",display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:7,flex:"0 0 auto"}}>
            {[
              {l:"Cash",v:`$${Math.round(budget/1000)}k`,s:`/$${level.budget/1000}k`,c:budget<level.budget*0.3?C.red:C.green},
              {l:"RAPI Grade",v:grade,s:`${cl(rapiRaw,0,1).toFixed(3)}`,c:gradeColor},
              {l:"Revenue/wk",v:`$${Math.round(weeklyRevenue/1000)}k`,s:"inflow",c:C.teal},
              {l:"Morale",v:`${Math.round(morale)}%`,s:morale<40?"Critical":morale<65?"Low":"Good",c:morale<40?C.red:morale<65?C.amber:C.green},
            ].map(x=>(
              <div key={x.l} style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:7,padding:"8px 10px"}}>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1,marginBottom:2}}>{x.l}</div>
                <div style={{fontFamily:F.display,fontSize:18,fontWeight:700,color:x.c}}>{x.v}</div>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.s}</div>
              </div>
            ))}
          </div>

          {/* Strategy + Tension row */}
          <div style={{padding:"0 14px 10px",display:"grid",gridTemplateColumns:"1fr 1fr",gap:7,flex:"0 0 auto"}}>
            {/* Current strategy */}
            <div style={{background:C.panel2,border:`1px solid ${curStrat.color}44`,borderRadius:8,padding:"9px 11px"}}>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1,marginBottom:5}}>📋 ORDERING POLICY</div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div style={{display:"flex",gap:6,alignItems:"center"}}>
                  <span style={{fontSize:16}}>{curStrat.icon}</span>
                  <div style={{fontFamily:F.ui,fontSize:12,fontWeight:700,color:curStrat.color}}>{curStrat.label}</div>
                </div>
                <button onClick={()=>setShowSimulator(true)} style={{background:`${curStrat.color}20`,border:`1px solid ${curStrat.color}55`,color:curStrat.color,padding:"3px 9px",borderRadius:5,fontFamily:F.mono,fontSize:9,cursor:"pointer"}}>Change →</button>
              </div>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,marginTop:4}}>{curStrat.orderRate||"custom"}/wk · {curStrat.safetyStock?(curStrat.safetyStock*100).toFixed(0)+"%":"custom"} safety</div>
            </div>
            {/* Geo tension */}
            <div style={{background:C.panel2,border:`1px solid ${geoTension>60?C.red:geoTension>30?C.amber:C.border}`,borderRadius:8,padding:"9px 11px"}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1}}>🌍 GEO TENSION</div>
                <span style={{fontSize:9,fontFamily:F.mono,color:geoTension>60?C.red:geoTension>30?C.amber:C.green,fontWeight:700}}>{Math.round(geoTension)}%</span>
              </div>
              <div style={{height:5,background:C.border,borderRadius:3}}>
                <div style={{height:"100%",width:`${geoTension}%`,background:geoTension>60?C.red:geoTension>30?C.amber:C.green,borderRadius:3,transition:"width 0.8s"}}/>
              </div>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,marginTop:4}}>
                {geoTension>60?"⚠ High: route disruptions likely":geoTension>30?"Instability detected. Monitor.":"Nominal."}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Operations panel */}
        <div style={{borderLeft:`1px solid ${C.border}`,background:C.panel,display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <div style={{padding:"10px 14px",borderBottom:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
            <div style={{fontFamily:F.ui,fontSize:13,fontWeight:700,color:C.textBright}}>Operations Centre</div>
            <div style={{display:"flex",gap:5}}>
              <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim,background:C.panel2,padding:"3px 7px",borderRadius:3}}>Wk {week} · {completedCrises}/{schedule.length} crises</span>
            </div>
          </div>
          <div style={{flex:1,overflowY:"auto",padding:"10px 13px",display:"flex",flexDirection:"column",gap:10}}>

            {/* Random events */}
            {randomEvents.length>0&&(
              <div>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.orange,letterSpacing:2,marginBottom:7}}>⚡ EVENTS — {randomEvents.length} RESPONSE NEEDED</div>
                {randomEvents.map(ev=><RandomEventCard key={ev.id} event={ev} onAccept={handleRandomAccept} onDecline={handleRandomDecline}/>)}
              </div>
            )}

            {/* Active crisis */}
            {activeCrisis && !resolved[activeCrisis.id] && (
              <div>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.red,letterSpacing:2,marginBottom:7}}>🚨 CRISIS — WEEK {week}</div>
                <CrisisCard crisis={activeCrisis} onDecision={handleCrisisDecision} budget={budget} z={z}/>
              </div>
            )}

            {/* Inventory */}
            <div>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:7}}>📦 INVENTORY</div>
              {[{icon:"🌿",n:"Hops",v:inventory.hops,max:1200,u:"kg",c:C.hopGreen,route:"hops"},
                {icon:"🛢️",n:"Kegs",v:inventory.kegs,max:400,u:"units",c:C.kegBlue,route:"kegs"},
                {icon:"🍾",n:"Bottles",v:inventory.bottles,max:12000,u:"units",c:C.bottleAmber,route:"bottles"}].map(x=>{
                const pct=cl(x.v/x.max,0,1); const low=pct<0.25; const dis=disruptedRoutes.includes(x.route);
                return (
                  <div key={x.n} style={{background:C.panel2,border:`1px solid ${dis?C.red:low?C.amber:C.border}`,borderRadius:7,padding:"8px 10px",marginBottom:5,cursor:"pointer"}} onClick={()=>setSelectedCity(x.route==="hops"?"ljubljana":x.route==="kegs"?"ghent":"antwerp")}>
                    <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                      <div style={{display:"flex",gap:6,alignItems:"center"}}>
                        <span style={{fontSize:14}}>{x.icon}</span>
                        <span style={{fontFamily:F.ui,fontSize:11,fontWeight:600,color:C.textBright}}>{x.n}</span>
                        {dis&&<span style={{fontSize:8,fontFamily:F.mono,color:C.red,background:C.redDim,padding:"1px 4px",borderRadius:2}}>DISRUPTED</span>}
                      </div>
                      <span style={{fontFamily:F.mono,fontSize:10,color:low?C.red:x.c,fontWeight:700}}>{x.v.toLocaleString()} {x.u}</span>
                    </div>
                    <div style={{height:4,background:C.border,borderRadius:2}}>
                      <div style={{height:"100%",width:`${pct*100}%`,background:low?C.red:x.c,borderRadius:2,transition:"width 0.5s"}}/>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Routes */}
            <div>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:7}}>🚚 ACTIVE ROUTES</div>
              <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:7,overflow:"hidden"}}>
                {ROUTES.filter(r=>!r.optional||exportRoutes.includes(r.id)).map((r,i,arr)=>{
                  const dis=disruptedRoutes.includes(r.id);
                  return (
                    <div key={r.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",borderBottom:i<arr.length-1?`1px solid ${C.border}`:"none"}}>
                      <div style={{display:"flex",gap:7,alignItems:"center"}}>
                        <span style={{fontSize:13}}>{r.icon}</span>
                        <div>
                          <div style={{fontSize:10,fontFamily:F.ui,color:C.text}}>{r.label}</div>
                          <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{r.weeks}wk lead</div>
                        </div>
                      </div>
                      <span style={{fontSize:9,fontFamily:F.mono,color:dis?C.red:C.green,fontWeight:700}}>{dis?"⚠ DISRUPTED":"● ACTIVE"}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Strategy action log */}
            {strategyLog.length>0&&(
              <div>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:7}}>🎛️ STRATEGY LOG</div>
                <div style={{display:"flex",flexDirection:"column",gap:4}}>
                  {strategyLog.slice(0,4).map((l,i)=>(
                    <div key={i} style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:6,padding:"6px 9px",display:"flex",gap:7,alignItems:"center"}}>
                      <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim}}>Wk {l.week}</div>
                      <div style={{fontSize:11,fontFamily:F.ui,color:C.text}}>{l.action}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Insights */}
            {["zScore","density"].some(p=>unlocked.includes(p))&&(
              <div>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:7}}>📈 INSIGHTS</div>
                {unlocked.includes("zScore")&&(
                  <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:7,padding:"9px 11px",marginBottom:6}}>
                    <div style={{fontSize:11,fontFamily:F.ui,fontWeight:700,color:C.textBright,marginBottom:6}}>Altman Z-Score Breakdown</div>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}>
                      {[["X₁ Working Cap","0.31"],["X₂ Retained Earn","0.18"],["X₃ EBIT/Assets","0.09"],["X₄ Equity/Liab","1.42"]].map(([l,v])=>(
                        <div key={l} style={{background:C.panel,borderRadius:4,padding:"5px 7px",display:"flex",justifyContent:"space-between"}}>
                          <span style={{fontSize:9,color:C.textDim,fontFamily:F.mono}}>{l}</span>
                          <span style={{fontSize:10,color:C.blue,fontFamily:F.mono,fontWeight:700}}>{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {unlocked.includes("density")&&(
                  <div style={{background:C.panel2,border:`1px solid ${C.border}`,borderRadius:7,padding:"9px 11px"}}>
                    <div style={{fontSize:11,fontFamily:F.ui,fontWeight:700,color:C.textBright,marginBottom:6}}>Risk Distribution</div>
                    <div style={{display:"flex",gap:7}}>
                      {[{l:"P(Bankrupt)",v:"28.4%",c:C.red},{l:"VaR 95%",v:"$22k",c:C.amber},{l:"Median",v:"$64k",c:C.green}].map(x=>(
                        <div key={x.l} style={{flex:1,background:C.panel,borderRadius:4,padding:"6px",textAlign:"center"}}>
                          <div style={{fontFamily:F.mono,fontSize:14,color:x.c,fontWeight:700}}>{x.v}</div>
                          <div style={{fontSize:8,color:C.textDim,marginTop:1}}>{x.l}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Crisis timeline */}
            <div>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:7}}>⏱ CRISIS TIMELINE</div>
              <div style={{display:"flex",flexDirection:"column",gap:4}}>
                {schedule.map(c=>{
                  const crisis=CRISES[c.id]; const done=resolved[c.id]; const curr=c.w===week&&!done; const future=c.w>week;
                  return (
                    <div key={c.id} style={{display:"flex",gap:7,alignItems:"center",padding:"5px 8px",borderRadius:6,background:curr?`${C.red}18`:done?`${C.green}0a`:C.panel2,border:`1px solid ${curr?C.red:done?C.green:C.border}`}}>
                      <div style={{width:22,height:22,borderRadius:"50%",background:done?C.green:curr?C.red:C.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,flexShrink:0}}>
                        {done?"✓":curr?crisis?.icon:future&&c.w>week+3?"?":crisis?.icon}
                      </div>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontSize:10,fontFamily:F.ui,fontWeight:600,color:done?C.green:curr?C.red:C.textDim,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                          {future&&c.w>week+2?"????? UNKNOWN EVENT":crisis?.title}
                        </div>
                        <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>Wk {c.w}{done?" · resolved":curr?" · ACTIVE":""}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Decision log */}
            {Object.keys(resolved).length>0&&(
              <div>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:7}}>✅ DECISION LOG</div>
                {schedule.filter(c=>resolved[c.id]).slice(-4).map(c=>{
                  const crisis=CRISES[c.id]; const opt=chosenOpts[c.id];
                  return (
                    <div key={c.id} style={{background:C.panel2,border:`1px solid ${C.green}30`,borderRadius:6,padding:"7px 9px",marginBottom:4,display:"flex",gap:7}}>
                      <span style={{fontSize:14}}>{crisis?.icon}</span>
                      <div>
                        <div style={{fontSize:10,fontFamily:F.ui,color:C.green,fontWeight:600}}>{opt?.label}</div>
                        <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>Wk {c.w} · −${opt?.cost?.toLocaleString()||0} · ζ {opt?.zDelta>=0?"+":""}{opt?.zDelta?.toFixed(1)}</div>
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

/* ─── ROOT ─── */
export default function App() {
  const [screen, setScreen] = useState("menu");
  const [level, setLevel] = useState(null);
  const start = lv => { setLevel(lv); setScreen("game"); };
  const nextLevel = id => { const lv = LEVELS.find(l=>l.id===id); if(lv) start(lv); else setScreen("menu"); };
  if (screen==="game" && level) return <Game level={level} onMenu={()=>setScreen("menu")} onNextLevel={nextLevel}/>;
  return <LevelSelect onSelect={start}/>;
}