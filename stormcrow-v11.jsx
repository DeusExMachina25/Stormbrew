import { useState, useEffect, useCallback, useMemo, useRef } from "react";

/* ═══════════════════════════════════════════════════════════════
   § 1  DESIGN TOKENS
═══════════════════════════════════════════════════════════════ */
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
  cyan:"#06B6D4", lime:"#84CC16", pink:"#EC4899",
  stratC:"#3B82F6", stratB:"#14B8A6", stratAg:"#F97316", stratCu:"#A855F7",
};
const F = {
  ui:"'IBM Plex Sans','Segoe UI',system-ui,sans-serif",
  mono:"'IBM Plex Mono','JetBrains Mono',monospace",
  display:"'Barlow Condensed','Oswald',sans-serif",
};

/* ═══════════════════════════════════════════════════════════════
   § 2  MATH ENGINE  (ported from brewerySupplyChain.js)
═══════════════════════════════════════════════════════════════ */
const BUDGET = 100_000;
const PRODUCTS = {
  kegs:    { demandMu:100,  demandSigma:50,  leadTime:2, orderCost:10, holdingCost:2, stockoutPenalty:20, salePrice:150 },
  bottles: { demandMu:1000, demandSigma:500, leadTime:1, orderCost:10, holdingCost:2, stockoutPenalty:20, salePrice:15  },
};
const HOPS = { leadTime:4, kgPerKeg:5, kgPerBottle:0.05, costPerKg:8 };
const Z_BANKRUPT = 1.23, Z_SAFE = 2.90;

/* Box-Muller normal sampler (clamped ≥ 0) */
function sampleNormal(mu, sigma) {
  const u1 = Math.random(), u2 = Math.random();
  const z  = Math.sqrt(-2 * Math.log(Math.max(1e-10, u1))) * Math.cos(2 * Math.PI * u2);
  return Math.max(0, mu + sigma * z);
}

/* Peter Acklam inverse normal CDF */
function normInvCDF(p) {
  const a = [-3.969683028665376e1,2.209460984245205e2,-2.759285104469687e2,1.383577518672690e2,-3.066479806614716e1,2.506628277459239];
  const b = [-5.447609879822406e1,1.615858368580409e2,-1.556989798598866e2,6.680131188771972e1,-1.328068155288572e1];
  const c = [-7.784894002430293e-3,-3.223964580411365e-1,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783];
  const d = [7.784695709041462e-3,3.224671290700398e-1,2.445134137142996,3.754408661907416];
  const pL=0.02425, pH=1-pL; let q,r;
  if (p<pL)   { q=Math.sqrt(-2*Math.log(p));      return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
  if (p<=pH)  { q=p-0.5; r=q*q;                   return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1); }
  q=Math.sqrt(-2*Math.log(1-p));
  return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
}

function computeEOQ(prod)                       { const {demandMu,orderCost,holdingCost}=PRODUCTS[prod]; return Math.round(Math.sqrt((2*demandMu*52*orderCost)/holdingCost)); }
function computeSafetyStock(prod,sl=0.95)       { const {demandSigma,leadTime}=PRODUCTS[prod]; return Math.round(normInvCDF(sl)*demandSigma*Math.sqrt(leadTime)); }
function computeROP(prod,sl=0.95)               { const {demandMu,leadTime}=PRODUCTS[prod]; return Math.round(demandMu*leadTime+computeSafetyStock(prod,sl)); }

const RECS = {
  kegs:    { eoq:computeEOQ("kegs"),    ss:computeSafetyStock("kegs"),    rop:computeROP("kegs")    },
  bottles: { eoq:computeEOQ("bottles"), ss:computeSafetyStock("bottles"), rop:computeROP("bottles") },
};

/* Helpers */
const cl   = (v,a,b) => Math.max(a,Math.min(b,v));
const rnd  = (lo,hi) => Math.random()*(hi-lo)+lo;
const fmt$ = v => { const n=Math.abs(v); const s=v<0?"-":""; return n>=1000?`${s}$${(n/1000).toFixed(1)}k`:`${s}$${Math.round(n)}`; };
const zSt  = z => z<Z_BANKRUPT?{l:"DISTRESS",c:C.red,bg:C.redFaint}:z<Z_SAFE?{l:"GREY ZONE",c:C.amber,bg:C.amberFaint}:{l:"SAFE",c:C.green,bg:C.greenFaint};

/* ── Single-run simulation (matches brewerySupplyChain.js exactly) ── */
function runSingleSim({ orderKegs, orderBottles, initialZ, serviceLevel=0.95, weeks=16, shockWeeks=[], crisisCosts=[] }) {
  const ropK = computeROP("kegs",    serviceLevel);
  const ropB = computeROP("bottles", serviceLevel);
  const hopsDemandPerWeek = PRODUCTS.kegs.demandMu*HOPS.kgPerKeg + PRODUCTS.bottles.demandMu*HOPS.kgPerBottle;

  let invK=150, invB=500, invH=hopsDemandPerWeek*4, budget=BUDGET, z=initialZ, bankrupt=false;
  const pipK=[], pipB=[], pipH=[];
  let acc = { orderingCost:0,holdingCost:0,stockoutCost:0,unitsSold:0,unitsStockout:0,
               kegsSold:0,kegsStockout:0,bottlesSold:0,bottlesStockout:0,
               budget, invK, invB, invH };
  const budgetPath=[budget], weeklyData=[];

  for (let w=1; w<=weeks; w++) {
    for (const p of pipK.filter(p=>p.at===w)) invK+=p.qty;
    for (const p of pipB.filter(p=>p.at===w)) invB+=p.qty;
    for (const p of pipH.filter(p=>p.at===w)) invH+=p.qty;

    const disrupted = shockWeeks.includes(w);
    const dK = Math.round(sampleNormal(PRODUCTS.kegs.demandMu,    disrupted?PRODUCTS.kegs.demandSigma*0.5:PRODUCTS.kegs.demandSigma));
    const dB = Math.round(sampleNormal(PRODUCTS.bottles.demandMu, disrupted?PRODUCTS.bottles.demandSigma*0.5:PRODUCTS.bottles.demandSigma));

    const hopsNeeded = dK*HOPS.kgPerKeg + dB*HOPS.kgPerBottle;
    const hopsFrac   = hopsNeeded>0 ? Math.min(1, invH/hopsNeeded) : 1;
    invH -= Math.min(invH, hopsNeeded*hopsFrac);
    const prodK = Math.floor(dK*hopsFrac), prodB = Math.floor(dB*hopsFrac);

    const soldK=Math.min(invK,prodK), soldB=Math.min(invB,prodB);
    const shortK=dK-soldK, shortB=dB-soldB;
    invK-=soldK; invB-=soldB;

    const wRev      = soldK*PRODUCTS.kegs.salePrice + soldB*PRODUCTS.bottles.salePrice;
    const wStockout = shortK*PRODUCTS.kegs.stockoutPenalty + shortB*PRODUCTS.bottles.stockoutPenalty;
    const wHolding  = invK*PRODUCTS.kegs.holdingCost + invB*PRODUCTS.bottles.holdingCost;

    let wOrder=0;
    const pendK = pipK.filter(p=>p.at>w).reduce((s,p)=>s+p.qty,0);
    const pendB = pipB.filter(p=>p.at>w).reduce((s,p)=>s+p.qty,0);

    if (!disrupted && invK+pendK < ropK && orderKegs>0) {
      const cost=orderKegs*PRODUCTS.kegs.orderCost;
      if (budget>=cost) { budget-=cost; wOrder+=cost; pipK.push({qty:orderKegs,at:w+PRODUCTS.kegs.leadTime}); }
    }
    if (invB+pendB < ropB && orderBottles>0) {
      const cost=orderBottles*PRODUCTS.bottles.orderCost;
      if (budget>=cost) { budget-=cost; wOrder+=cost; pipB.push({qty:orderBottles,at:w+PRODUCTS.bottles.leadTime}); }
    }
    if (invH < hopsDemandPerWeek*2) {
      const hQty=hopsDemandPerWeek*8, hCost=hQty*HOPS.costPerKg;
      if (budget>=hCost) { budget-=hCost; pipH.push({qty:hQty,at:w+HOPS.leadTime}); }
    }

    const crisisCostThisWeek = crisisCosts[w] || 0;
    budget += wRev - wHolding - wStockout - crisisCostThisWeek;
    if (budget < BUDGET) z = cl(z+(Math.random()-0.52)*0.11, 0.5, 4.0);
    if (z < Z_BANKRUPT || budget < -10000) { bankrupt=true; break; }

    acc.orderingCost+=wOrder; acc.holdingCost+=wHolding; acc.stockoutCost+=wStockout;
    acc.unitsSold+=soldK+soldB; acc.unitsStockout+=shortK+shortB;
    acc.kegsSold+=soldK; acc.kegsStockout+=shortK; acc.bottlesSold+=soldB; acc.bottlesStockout+=shortB;
    acc.budget=budget; acc.invK=invK; acc.invB=invB; acc.invH=invH;
    budgetPath.push(budget);

    weeklyData.push({ week:w, invK, invB, invHKg:Math.round(invH*10)/10,
      dK, dB, soldK, soldB, shortK, shortB,
      wOrder:Math.round(wOrder), wHolding:Math.round(wHolding), wStockout:Math.round(wStockout),
      wRev:Math.round(wRev), budget:Math.round(budget), z:Math.round(z*100)/100 });
  }
  return { budgetPath, weeklyData, finalBudget:budget, finalZ:z, bankrupt,
    totalRevenue: weeklyData.reduce((s,r)=>s+r.wRev,0),
    totalOrder:   weeklyData.reduce((s,r)=>s+r.wOrder,0),
    totalHolding: weeklyData.reduce((s,r)=>s+r.wHolding,0),
    totalStockout:weeklyData.reduce((s,r)=>s+r.wStockout,0),
    kegsSold:acc.kegsSold, bottlesSold:acc.bottlesSold,
    kegsStockout:acc.kegsStockout, bottlesStockout:acc.bottlesStockout,
  };
}

/* ── Monte Carlo wrapper ── */
function runMC({ orderKegs, orderBottles, initialZ=2.5, serviceLevel=0.95, weeks=16, runs=120, shockWeeks=[], crisisCosts=[] }) {
  const allRuns=[], budgetPaths=[];
  for (let i=0;i<runs;i++) {
    const r=runSingleSim({orderKegs,orderBottles,initialZ,serviceLevel,weeks,shockWeeks,crisisCosts});
    allRuns.push(r); budgetPaths.push(r.budgetPath);
  }
  const finals=allRuns.map(r=>r.finalBudget).sort((a,b)=>a-b);
  const pct=p=>finals[Math.floor(p*runs/100)]??finals[finals.length-1];
  const mean=arr=>arr.reduce((s,v)=>s+v,0)/arr.length;

  const bandData=Array.from({length:weeks+1},(_,i)=>{
    const vals=budgetPaths.map(p=>p[Math.min(i,p.length-1)]??p[p.length-1]).sort((a,b)=>a-b);
    const n=vals.length;
    return{w:i, p5:vals[Math.floor(0.05*n)]??0, p25:vals[Math.floor(0.25*n)]??0,
           p50:vals[Math.floor(0.50*n)]??0, p75:vals[Math.floor(0.75*n)]??0, p95:vals[Math.floor(0.95*n)]??0};
  });

  const representativeRun=allRuns.reduce((best,r)=>Math.abs(r.finalBudget-pct(50))<Math.abs(best.finalBudget-pct(50))?r:best);

  return {
    bandData, representativeRun,
    pBankrupt: allRuns.filter(r=>r.bankrupt).length/runs,
    var95:pct(5), median:pct(50), p75:pct(75), p90:pct(90),
    avgFinalZ:    mean(allRuns.map(r=>r.finalZ)),
    avgRevenue:   mean(allRuns.map(r=>r.totalRevenue)),
    avgOrder:     mean(allRuns.map(r=>r.totalOrder)),
    avgHolding:   mean(allRuns.map(r=>r.totalHolding)),
    avgStockout:  mean(allRuns.map(r=>r.totalStockout)),
    avgKegsSold:  mean(allRuns.map(r=>r.kegsSold)),
    avgBottlesSold:mean(allRuns.map(r=>r.bottlesSold)),
    recommendations: RECS,
    budgetWarning: pct(50)<0 ? `Median simulation goes bankrupt. Budget exhausted.` : null,
  };
}

/* Ordering quantities by strategy */
const STRATEGY_ORDERS = {
  conservative:{ kegs:Math.round(RECS.kegs.eoq*1.5),    bottles:Math.round(RECS.bottles.eoq*1.5),    label:"Conservative", icon:"🛡️", color:C.stratC  },
  balanced:    { kegs:RECS.kegs.eoq,                     bottles:RECS.bottles.eoq,                     label:"Balanced",     icon:"⚖️", color:C.stratB  },
  aggressive:  { kegs:Math.round(RECS.kegs.eoq*0.65),    bottles:Math.round(RECS.bottles.eoq*0.65),    label:"Aggressive",   icon:"⚡", color:C.stratAg },
  custom:      { kegs:RECS.kegs.eoq,                     bottles:RECS.bottles.eoq,                     label:"Custom",       icon:"🎛️", color:C.stratCu },
};

/* ═══════════════════════════════════════════════════════════════
   § 3  CRISIS & EVENT DATA
═══════════════════════════════════════════════════════════════ */
const CRISES = {
  hop_quarantine:{ id:"hop_quarantine",icon:"🚫",title:"Hop Shipment Quarantined",type:"critical",color:C.red,affectedCity:"ljubljana",
    story:"Your Dragonleaf hops flagged at the Belgian border for phytosanitary inspection. Won't clear for 3 weeks. Hops pipeline stops.",
    consequence:"No hops → no beer. Production gate closes in 6 days.",
    options:[
      {id:"air", icon:"✈️",label:"Emergency Air Freight",cost:12400,zDelta:0.30,shockWeeks:[],desc:"Fly hops from Frankfurt. Production continues uninterrupted.",outcome:"Hops secured via Frankfurt airbridge. Brewing continues at full capacity."},
      {id:"spot",icon:"🤝",label:"Spot Market Purchase",  cost:6800, zDelta:0.10,shockWeeks:[1],desc:"Local broker — 3× rate, limited volume.",outcome:"Spot hops acquired. Minor quality variation. 1-week partial disruption."},
      {id:"wait",icon:"⏳",label:"Wait for Clearance",    cost:4200, zDelta:-0.40,shockWeeks:[1,2,3],desc:"Gamble on customs release. 3-week stockout risk.",outcome:"Customs delayed. Stockout penalties hit hard across 3 weeks."},
    ]},
  zythos:{ id:"zythos",icon:"🎉",title:"Zythos Festival Demand Surge",type:"high",color:C.amber,affectedCity:"leuven",
    story:"Leuven's largest beer festival in 2 weeks. Retailers ordering 34% above baseline. Keg demand surges to 135/week.",
    consequence:"Miss it → lose $18,000 revenue window AND long-term bar contracts.",
    options:[
      {id:"full",   icon:"🏭",label:"Full Scale-Up",   cost:8000, zDelta:0.50,shockWeeks:[],desc:"Order all extra materials now. Fill every keg order.",outcome:"Festival fully supplied. Revenue spike +34%. Bar relationships locked."},
      {id:"partial",icon:"⚖️",label:"Partial (60%)", cost:3500, zDelta:0.20,shockWeeks:[],desc:"Meet majority of demand without overcommitting.",outcome:"60% of surge met. Revenue +18%. Some stockouts managed."},
      {id:"hold",   icon:"🛡️",label:"Hold Position", cost:0,    zDelta:-0.10,shockWeeks:[],desc:"Preserve cash. Miss the festival window entirely.",outcome:"Festival revenue lost. Competitors gained share. CFO notes missed opportunity."},
    ]},
  alps_closure:{ id:"alps_closure",icon:"🏔️",title:"Brenner Pass Rockfall",type:"high",color:C.amber,affectedCity:"munich",
    story:"Rockfall sealed the Brenner Pass for 72h. Keg steel from Milan stuck. Only 62 kegs remain in stock.",
    consequence:"Without intervention, keg production halts in Week+2.",
    options:[
      {id:"france",  icon:"🗺️",label:"Reroute via France",cost:4200, zDelta:0.15,shockWeeks:[1],   desc:"Longer route via Lyon. 3-day delay, manageable.",outcome:"Kegs rerouted. 3-day delay absorbed without stockout."},
      {id:"domestic",icon:"🏗️",label:"Belgian Domestic",  cost:9100, zDelta:0.35,shockWeeks:[],    desc:"Source locally. No delay, highest cost.",outcome:"Local keg steel secured. Zero disruption. Premium paid."},
      {id:"pivot",   icon:"🍾",label:"Bottles Only",       cost:-1200,zDelta:-0.05,shockWeeks:[1,2],desc:"Shift to bottle-only production. Keg clients wait.",outcome:"Keg clients frustrated. Bottle line runs at capacity. Revenue dips 15%."},
    ]},
  bottling_jam:{ id:"bottling_jam",icon:"⚙️",title:"Bottling Line Failure",type:"medium",color:C.blue,affectedCity:"leuven",
    story:"Filler-valve seal blew on Line 2. Bottle throughput down 65%. Your 1,000/week bottle production is capped at 350.",
    consequence:"Bottle backlog builds. Retailers will cancel orders after 2 weeks.",
    options:[
      {id:"repair",   icon:"🔧",label:"Emergency Repair",  cost:3200,zDelta:0.20,shockWeeks:[1],   desc:"24h on-site engineer. Line back Friday.",outcome:"Line repaired. Back to full throughput by Week+1."},
      {id:"contract", icon:"🤝",label:"Contract Brewer",   cost:5500,zDelta:0.10,shockWeeks:[],    desc:"Subcontract bottling to Haacht. Slight quality audit.",outcome:"Haacht Brewery handles overflow. No stockout but margin tightens."},
      {id:"delay",    icon:"📞",label:"Delay Orders",      cost:8000,zDelta:-0.45,shockWeeks:[1,2],desc:"Call retailers. Penalty clauses trigger.",outcome:"$8,000 in delay penalties. Bottle stockout hits across 2 weeks."},
    ]},
  eu_tariff:{ id:"eu_tariff",icon:"🏛️",title:"EU Import Tariff +28%",type:"geopolitical",color:C.purple,affectedCity:"antwerp",
    story:"New EU hops import tariff effective immediately. Slovenian hop costs jump from $8/kg to $10.24/kg — adding $1,400/month to base cost.",
    consequence:"Margin squeeze begins immediately. Ongoing cost pressure.",
    options:[
      {id:"absorb",  icon:"💸",label:"Absorb Cost",        cost:14000,zDelta:-0.30,shockWeeks:[],desc:"Maintain relationships. Hit the bottom line.",outcome:"Costs absorbed. CFO flags ongoing $1,400/month drag."},
      {id:"belgian", icon:"🇧🇪",label:"Belgian Hops Switch",cost:7500, zDelta:0.10,shockWeeks:[],desc:"Transition to Poperinge hops. 6-week switch.",outcome:"Domestic hops locked in. Tariff avoided. Minor taste adjustment."},
      {id:"raise",   icon:"📈",label:"Raise Prices 12%",  cost:-3000,zDelta:0.15,shockWeeks:[],desc:"Pass costs to premium retail buyers.",outcome:"Revenue up 12% net. Premium positioning improved. Some volume lost."},
    ]},
  cyber_attack:{ id:"cyber_attack",icon:"💻",title:"ERP Ransomware Attack",type:"critical",color:C.red,affectedCity:"leuven",
    story:"Ransomware locked your SAP ERP and warehouse management systems. No order visibility. Automated reorder triggers are blind.",
    consequence:"Manual operations only. Ordering errors compound daily.",
    options:[
      {id:"pay",      icon:"💳",label:"Pay Ransom",         cost:18000,zDelta:-0.20,shockWeeks:[],  desc:"Bitcoin payment — systems back in 48h.",outcome:"Systems restored. Cybersecurity audit mandatory. Insurance claim filed."},
      {id:"restore",  icon:"💾",label:"Restore from Backup",cost:4500, zDelta:0.25,shockWeeks:[1,2],desc:"48h outage. Manual ops + partial data loss.",outcome:"Restored from backup. 2 weeks of manual ordering with errors."},
      {id:"manual",   icon:"📋",label:"Full Manual Mode",  cost:2800, zDelta:-0.35,shockWeeks:[1,2,3],desc:"Run ops manually. Weeks of errors ahead.",outcome:"Manual ops. Significant reorder errors over 3 weeks. Z drops."},
    ]},
  energy_crisis:{ id:"energy_crisis",icon:"⚡",title:"Belgian Energy Price Spike +180%",type:"high",color:C.orange,affectedCity:"leuven",
    story:"Grid instability forces spot energy contracts. Brewery energy costs triple. Refrigeration and brewing add $2,400/week.",
    consequence:"Fixed cost base expands 20%. Margins compress indefinitely.",
    options:[
      {id:"hedged",   icon:"🔒",label:"Hedge via Futures",  cost:8000, zDelta:0.20,shockWeeks:[],  desc:"Lock in forward contracts. Predictable costs.",outcome:"Energy costs hedged for 8 weeks. Planning visibility restored."},
      {id:"reduce",   icon:"📉",label:"Reduce Output 30%", cost:2400, zDelta:-0.15,shockWeeks:[1,2],desc:"Cut production. Save energy. Lose revenue.",outcome:"30% production cut. Energy bill drops. Revenue down $9,000/week."},
      {id:"pass",     icon:"💰",label:"Pass to Buyers",     cost:-1600,zDelta:0.10, shockWeeks:[], desc:"Add energy surcharge to invoices.",outcome:"Buyers accept surcharge reluctantly. Revenue covers energy spike."},
    ]},
  compound_storm:{ id:"compound_storm",icon:"🌊",title:"North Sea Compound Disruption",type:"critical",color:C.red,affectedCity:"rotterdam",
    story:"Storm Bjarne closed Rotterdam for 4 days AND Hamburg for 2 days simultaneously. Both export routes frozen. 12 inbound containers stuck at anchor.",
    consequence:"No inbound deliveries. No outbound exports. 3-week supply shock.",
    options:[
      {id:"antwerp_only",icon:"⚓",label:"Antwerp Emergency",cost:7800,zDelta:0.15,shockWeeks:[1],  desc:"Emergency Antwerp routing for critical inbound.",outcome:"Critical components rerouted via Antwerp. 1-week partial recovery."},
      {id:"air_bridge",  icon:"✈️",label:"Air Bridge",       cost:19500,zDelta:0.35,shockWeeks:[],  desc:"Fly all inbound material. Very costly.",outcome:"Full air bridge. Zero disruption. Significant cost hit."},
      {id:"halt",        icon:"⏸️",label:"Halt Operations",  cost:5200, zDelta:-0.55,shockWeeks:[1,2,3],desc:"Pause production. Wait for ports to clear.",outcome:"3-week production halt. Massive stockout penalties. Z falls sharply."},
    ]},
  singapore_customs:{ id:"singapore_customs",icon:"🇸🇬",title:"Singapore Customs Hold",type:"high",color:C.teal,affectedCity:"singapore",
    story:"MAS flagged a documentation error in your export paperwork. 3 containers of premium Stormcrow held at Tanjong Pagar Terminal.",
    consequence:"$180,000 shipment frozen. Export route revenue paused.",
    options:[
      {id:"expedite",icon:"📑",label:"Expedite Paperwork",cost:4200,zDelta:0.15,shockWeeks:[],  desc:"Local agent resolves in 5 days.",outcome:"Containers released in 5 days. Export route resumes."},
      {id:"hk_reroute",icon:"🚢",label:"Reroute via HK",  cost:6800,zDelta:0.10,shockWeeks:[1],desc:"Redirect via Hong Kong port.",outcome:"HK routing adds 1 week but clears immediately."},
      {id:"pause",   icon:"⏸️",label:"Pause Asia Exports",cost:9200,zDelta:-0.25,shockWeeks:[1,2,3],desc:"Halt and negotiate. Long process.",outcome:"Export revenue suspended for 3 weeks. Buyers move to alternative suppliers."},
    ]},
};

const ALL_CRISIS_IDS = Object.keys(CRISES);

/* Random events */
const RANDOM_EVENTS = [
  {id:"suez_tension",icon:"🚢",title:"Suez Canal Restriction",color:C.orange,type:"geopolitical",
    desc:"Transit fees up 18% due to Red Sea tensions. All Mediterranean routes affected.",
    effect:{cost:2200,zDelta:-0.08,routeBlock:"suez"}},
  {id:"brussels_deal",icon:"🏢",title:"Brussels HQ Partnership",color:C.green,type:"opportunity",
    desc:"Major Brussels retailer wants exclusive supply of 400 extra kegs/month at premium.",
    effect:{cost:3500,revenue:8500,zDelta:0.18,routeUnlock:"brussels_route"}},
  {id:"antwerp_strike",icon:"⚒️",title:"Antwerp Port Workers Strike",color:C.red,type:"disruption",
    desc:"IBB dockers walk out. Antwerp container operations at 15% capacity for 5 days.",
    effect:{cost:0,zDelta:-0.12,routeBlock:"antwerp"}},
  {id:"ghent_festival",icon:"🎪",title:"Ghent Festivities Order",color:C.amber,type:"opportunity",
    desc:"City of Ghent orders 800 special-edition bottles for Gentse Feesten.",
    effect:{cost:2800,revenue:12000,zDelta:0.22}},
  {id:"istanbul_flare",icon:"⚠️",title:"Bosphorus Strait Alert",color:C.orange,type:"geopolitical",
    desc:"Naval exercises restrict tanker traffic through Istanbul Strait.",
    effect:{cost:0,zDelta:-0.07}},
  {id:"dubai_buyer",icon:"🏙️",title:"Dubai Luxury Buyer Identified",color:C.purple,type:"opportunity",
    desc:"Gulf-based luxury importer offers 10-month exclusive. Premium +22% on bottles.",
    effect:{cost:4500,revenue:11500,zDelta:0.28,routeUnlock:"export_dubai"}},
  {id:"hops_windfall",icon:"🌱",title:"Slovenian Harvest Windfall",color:C.lime,type:"opportunity",
    desc:"Early harvest surplus drops Saaz hop prices 31%. 3-month window to stock up.",
    effect:{cost:3200,revenue:0,zDelta:0.12}},
  {id:"cold_snap",icon:"❄️",title:"Northern Europe Cold Snap",color:C.cyan,type:"disruption",
    desc:"Logistics freeze across Belgium, Netherlands, Germany. 4-day delivery halt.",
    effect:{cost:1800,zDelta:-0.09,routeBlock:"ghent"}},
  {id:"cairo_export",icon:"🇪🇬",title:"Cairo Importer Inquiry",color:C.amber,type:"opportunity",
    desc:"Egyptian premium hospitality chain requests 600 bottles/month supply contract.",
    effect:{cost:5200,revenue:9800,zDelta:0.20,routeUnlock:"export_cairo"}},
  {id:"energy_rebate",icon:"⚡",title:"Government Energy Rebate",color:C.green,type:"opportunity",
    desc:"Belgian federal government extends €4,800 brewery energy efficiency rebate.",
    effect:{cost:-4800,revenue:0,zDelta:0.08}},
];

/* ═══════════════════════════════════════════════════════════════
   § 4  ROLE DEFINITIONS  (all budgets $100k, configurable weeks/risk)
═══════════════════════════════════════════════════════════════ */
const ROLE_TEMPLATES = [
  {id:"intern",     name:"Intern / Friend",       emoji:"🎓", sub:"Learn the mechanics",        color:C.lime,
    infoLevel:"full",  defaultWeeks:12,
    description:"Full guidance mode. All hints enabled. Crisis decisions come with simulation previews. Perfect for first-timers.",
    badge:"💡 All hints & tutorials enabled",
    riskCrisisMap:{low:2, medium:3, high:5, extreme:7}},
  {id:"ops_manager",name:"Operations Manager",    emoji:"🏭", sub:"Primary Decision Mode",      color:C.teal,
    infoLevel:"standard", defaultWeeks:14,
    description:"Manage day-to-day supply chain under realistic geopolitical and operational pressure. No hand-holding.",
    badge:"🔧 Logistics-focused decision mode",
    riskCrisisMap:{low:3, medium:5, high:7, extreme:9}},
  {id:"sc_analyst", name:"Supply Chain Analyst",  emoji:"📊", sub:"Full Analytical Depth",      color:C.blue,
    infoLevel:"analyst", defaultWeeks:16,
    description:"Full Monte Carlo, Z-score decomposition, RAPI scoring, and EOQ recommendations visible at all times.",
    badge:"📈 Monte Carlo + Z-decomp + RAPI enabled",
    riskCrisisMap:{low:4, medium:6, high:8, extreme:11}},
  {id:"cfo",        name:"CEO / CFO",              emoji:"💼", sub:"Board-Level Strategic View", color:C.purple,
    infoLevel:"cfo",   defaultWeeks:18,
    description:"Hardest difficulty. Financial distress signals come fast. External CFO Dashboard integration slot reserved.",
    badge:"💼 External CFO Dashboard integration ready",
    riskCrisisMap:{low:5, medium:8, high:11, extreme:14}},
];

const RISK_LEVELS = [
  {id:"low",      label:"Low",     desc:"Calm waters — 1-2 crises max",     icon:"🟢", serviceLevel:0.99},
  {id:"medium",   label:"Medium",  desc:"Industry standard volatility",      icon:"🟡", serviceLevel:0.95},
  {id:"high",     label:"High",    desc:"High geopolitical pressure",        icon:"🟠", serviceLevel:0.90},
  {id:"extreme",  label:"Extreme", desc:"Everything that can go wrong, will",icon:"🔴", serviceLevel:0.80},
];

function buildCrisisSchedule(crisisCount, weeks) {
  const pool = [...ALL_CRISIS_IDS].sort(()=>Math.random()-0.5);
  const selected = pool.slice(0, Math.min(crisisCount, pool.length));
  const minGap = Math.max(2, Math.floor(weeks / (selected.length + 1)));
  const schedule = [];
  let nextWeek = Math.floor(minGap * 0.6) + 1;
  for (const id of selected) {
    const w = Math.min(nextWeek + Math.round(rnd(-1,1)), weeks - 1);
    schedule.push({ w: Math.max(1, w), id });
    nextWeek += minGap + Math.round(rnd(-1,2));
    if (nextWeek >= weeks) break;
  }
  return schedule.sort((a,b)=>a.w-b.w);
}

/* ═══════════════════════════════════════════════════════════════
   § 5  ZOOMABLE GEO MAP
═══════════════════════════════════════════════════════════════ */
const CITIES = {
  leuven:    {x:310,y:155,label:"Leuven",role:"brewery",   icon:"⚗",  color:C.teal},
  antwerp:   {x:305,y:135,label:"Antwerp",role:"port",     icon:"⚓",  color:C.blue},
  ghent:     {x:280,y:148,label:"Ghent",  role:"supplier", icon:"🏭",  color:C.green},
  ljubliana: {x:410,y:168,label:"Ljubljana",role:"hops",   icon:"🌿",  color:C.lime},
  rotterdam: {x:308,y:118,label:"Rotterdam",role:"port",   icon:"⚓",  color:C.blue},
  hamburg:   {x:362,y:108,label:"Hamburg",role:"port",     icon:"⚓",  color:C.blue},
  munich:    {x:386,y:162,label:"Munich", role:"steel",    icon:"🔩",  color:C.amber},
  istanbul:  {x:508,y:210,label:"Istanbul",role:"geo",     icon:"🕌",  color:C.orange},
  cairo:     {x:540,y:298,label:"Cairo",  role:"export",   icon:"🏛️",  color:C.amber},
  dubai:     {x:620,y:290,label:"Dubai",  role:"export",   icon:"🏙️",  color:C.purple},
  singapore: {x:720,y:318,label:"Singapore",role:"hub",   icon:"🦁",  color:C.teal},
  rotterdam2:{x:308,y:118,label:"Rotterdam",role:"port",  icon:"⚓",  color:C.blue},
};

const ROUTES = [
  {id:"hops",         from:"ljubliana",  to:"leuven",  color:C.lime,    label:"Hops (4wk)"},
  {id:"kegs",         from:"munich",     to:"leuven",  color:C.amber,   label:"Keg Steel (3wk)"},
  {id:"bottles_in",   from:"ghent",      to:"leuven",  color:C.green,   label:"Bottles (1wk)"},
  {id:"export_ant",   from:"leuven",     to:"antwerp", color:C.blue,    label:"Export → Antwerp"},
  {id:"export_cairo", from:"antwerp",    to:"cairo",   color:C.amber,   label:"Export Cairo", optional:true},
  {id:"export_dubai", from:"antwerp",    to:"dubai",   color:C.purple,  label:"Export Dubai",  optional:true},
  {id:"export_sg",    from:"rotterdam",  to:"singapore",color:C.teal,   label:"Export Singapore",optional:true},
];

function GeoMap({ disruptedRoutes=[], exportRoutes=[], activeCrisisCity=null, week=0, decisions=[], onCityClick }) {
  const svgRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [pan,  setPan]  = useState({x:0,y:0});
  const [dragging, setDragging] = useState(null);
  const [hovCity,  setHovCity]  = useState(null);
  const [hovRoute, setHovRoute] = useState(null);
  const [popupCity, setPopupCity] = useState(null);

  const MIN_Z=0.5, MAX_Z=4.0;

  const handleWheel = useCallback(e=>{
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1.15 : 0.87;
    setZoom(z=>cl(z*delta, MIN_Z, MAX_Z));
  },[]);

  useEffect(()=>{
    const el = svgRef.current;
    if (!el) return;
    el.addEventListener("wheel", handleWheel, {passive:false});
    return ()=>el.removeEventListener("wheel", handleWheel);
  },[handleWheel]);

  const handleMouseDown = e=>{ if(e.button===0) setDragging({x:e.clientX-pan.x, y:e.clientY-pan.y}); };
  const handleMouseMove = e=>{ if(dragging) setPan({x:e.clientX-dragging.x, y:e.clientY-dragging.y}); };
  const handleMouseUp   = ()=>setDragging(null);

  const transform = `translate(${pan.x},${pan.y}) scale(${zoom})`;
  const dot = t => {
    const len = ROUTES.find(r=>r.id==="hops")?.id ? 1 : 0;
    return ((week*0.15 + t) % 1);
  };

  const crisisDecisionMap = {};
  decisions.forEach(d=>{ const c=CRISES[d.crisisId]; if(c?.affectedCity) crisisDecisionMap[c.affectedCity]=d; });

  return(
    <div style={{background:C.panel,borderRadius:10,overflow:"hidden",position:"relative",userSelect:"none"}}>
      {/* Zoom controls */}
      <div style={{position:"absolute",top:8,right:8,zIndex:10,display:"flex",flexDirection:"column",gap:3}}>
        {[["＋",1.25],["−",0.8],["⊡",null]].map(([l,d])=>(
          <button key={l} onClick={()=>d?setZoom(z=>cl(z*d,MIN_Z,MAX_Z)):(setZoom(1),setPan({x:0,y:0}))}
            style={{width:24,height:24,background:C.panel2,border:`1px solid ${C.borderHi}`,color:C.text,borderRadius:4,cursor:"pointer",fontFamily:F.mono,fontSize:11,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center"}}>
            {l}
          </button>
        ))}
        <div style={{fontSize:7,fontFamily:F.mono,color:C.textDim,textAlign:"center"}}>{(zoom*100).toFixed(0)}%</div>
      </div>
      <div style={{fontSize:7,fontFamily:F.mono,color:C.textDim,position:"absolute",bottom:4,left:8,zIndex:10}}>
        Scroll to zoom · Drag to pan · Click city for details
      </div>

      <svg ref={svgRef} viewBox="0 0 760 360" width="100%" style={{display:"block",cursor:dragging?"grabbing":"grab",height:260}}
        onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>

        <g transform={transform}>
          {/* Ocean background */}
          <rect x={0} y={0} width={760} height={360} fill="#0A1628"/>

          {/* Landmasses */}
          {/* Europe */}
          <path d="M180,60 L480,60 L520,90 L540,130 L510,170 L480,190 L420,200 L380,210 L340,200 L300,210 L260,200 L230,180 L200,160 L180,140 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.5}/>
          {/* Iberia */}
          <path d="M180,130 L230,125 L240,170 L220,200 L190,195 L170,175 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.5}/>
          {/* UK/Ireland */}
          <path d="M230,70 L260,65 L270,90 L255,100 L230,95 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.5}/>
          <path d="M205,75 L218,72 L215,88 L200,86 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.5}/>
          {/* Scandinavia */}
          <path d="M350,40 L400,35 L420,55 L400,75 L370,80 L340,65 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.5}/>
          {/* Balkans/Turkey */}
          <path d="M430,170 L520,165 L560,185 L570,210 L540,225 L500,220 L460,200 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.5}/>
          {/* North Africa */}
          <path d="M220,250 L600,245 L610,310 L200,315 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.5}/>
          {/* Arabian Peninsula */}
          <path d="M560,240 L650,240 L670,320 L590,330 L555,290 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.5}/>
          {/* South/SE Asia hint */}
          <path d="M680,270 L760,265 L760,340 L700,340 Z" fill="#0D1F14" stroke={C.borderHi} strokeWidth={0.3}/>

          {/* Grid lines */}
          {[80,120,160,200,240,280].map(y=>(
            <line key={y} x1={0} y1={y} x2={760} y2={y} stroke={C.border} strokeWidth={0.3} opacity={0.4}/>
          ))}
          {[100,200,300,400,500,600,700].map(x=>(
            <line key={x} x1={x} y1={0} x2={x} y2={360} stroke={C.border} strokeWidth={0.3} opacity={0.4}/>
          ))}

          {/* Sea labels */}
          {[{x:160,y:90,l:"NORTH SEA"},{x:340,y:240,l:"MEDITERRANEAN"},{x:470,y:255,l:"SUEZ"},{x:640,y:240,l:"ARABIAN SEA"},{x:700,y:300,l:"INDIAN OCEAN"}].map(s=>(
            <text key={s.l} x={s.x} y={s.y} fill={C.borderHi} fontSize={7} fontFamily={F.mono} textAnchor="middle" opacity={0.6}>{s.l}</text>
          ))}

          {/* Routes */}
          {ROUTES.map(r=>{
            const from=CITIES[r.from], to=CITIES[r.to];
            if (!from||!to) return null;
            const isOptional=r.optional&&!exportRoutes.includes(r.id);
            const isDisrupted=disruptedRoutes.includes(r.id)||disruptedRoutes.includes(r.from)||disruptedRoutes.includes(r.to);
            if (isOptional) return null;
            const isHov=hovRoute===r.id;
            const mx=(from.x+to.x)/2, my=(from.y+to.y)/2-28;
            const len=Math.sqrt((to.x-from.x)**2+(to.y-from.y)**2);
            const animT=((week*0.18)%1);
            const ax=from.x+(to.x-from.x)*animT, ay=from.y+(to.y-from.y)*animT;
            return(
              <g key={r.id} onMouseEnter={()=>setHovRoute(r.id)} onMouseLeave={()=>setHovRoute(null)}>
                <path d={`M${from.x} ${from.y} Q${mx} ${my} ${to.x} ${to.y}`}
                  fill="none" stroke={isDisrupted?C.red:r.color}
                  strokeWidth={isHov?2.5:isDisrupted?2:1.5}
                  strokeDasharray={isDisrupted?"5,4":isOptional?"3,3":"none"}
                  opacity={isDisrupted?0.9:0.65}/>
                {/* Animated packet */}
                {!isDisrupted&&(
                  <circle cx={ax} cy={ay} r={2.5} fill={r.color} opacity={0.9}/>
                )}
                {isHov&&(
                  <text x={mx} y={my-4} textAnchor="middle" fill={r.color} fontSize={8} fontFamily={F.mono}>{r.label}</text>
                )}
                {isDisrupted&&(
                  <text x={mx} y={my-4} textAnchor="middle" fill={C.red} fontSize={8} fontFamily={F.mono} fontWeight={700}>⚠ DISRUPTED</text>
                )}
              </g>
            );
          })}

          {/* Cities */}
          {Object.entries(CITIES).map(([id,city])=>{
            if (id==="rotterdam2") return null;
            const hasDecision=crisisDecisionMap[id];
            const isCrisis=activeCrisisCity===id;
            const isHov=hovCity===id;
            const r=isCrisis?10:isHov?8:6;
            const pulse=isCrisis||isHov;
            return(
              <g key={id} style={{cursor:"pointer"}}
                onMouseEnter={()=>setHovCity(id)} onMouseLeave={()=>setHovCity(null)}
                onClick={()=>{ onCityClick&&onCityClick({id,...city,decision:hasDecision}); }}>
                {pulse&&<circle cx={city.x} cy={city.y} r={r+5} fill={isCrisis?C.red:city.color} opacity={0.12}/>}
                <circle cx={city.x} cy={city.y} r={r} fill={isCrisis?C.red:city.color} opacity={0.9}/>
                <text x={city.x} y={city.y+3} textAnchor="middle" fontSize={isCrisis?9:7} fill={C.bg}>{city.icon}</text>
                <text x={city.x} y={city.y-r-3} textAnchor="middle" fill={isCrisis?C.red:isHov?city.color:C.textDim} fontSize={8} fontFamily={F.mono} fontWeight={isHov||isCrisis?700:400}>{city.label}</text>
                {hasDecision&&(
                  <circle cx={city.x+7} cy={city.y-7} r={3.5} fill={C.green} stroke={C.bg} strokeWidth={0.8}/>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* City popup */}
      {popupCity&&(
        <div style={{position:"absolute",left:0,top:0,right:0,bottom:0,pointerEvents:"none",display:"flex",alignItems:"flex-start",justifyContent:"flex-end",padding:8}}>
          <div style={{background:C.panel,border:`1px solid ${popupCity.color}`,borderRadius:8,padding:"10px 13px",maxWidth:180,pointerEvents:"all"}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
              <span style={{fontSize:13}}>{popupCity.icon}</span>
              <button onClick={()=>setPopupCity(null)} style={{background:"none",border:"none",color:C.textDim,cursor:"pointer",fontSize:12,padding:0}}>✕</button>
            </div>
            <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:popupCity.color}}>{popupCity.label}</div>
            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,marginTop:2}}>{popupCity.role?.toUpperCase()}</div>
            {popupCity.decision&&(
              <div style={{marginTop:6,fontSize:9,fontFamily:F.mono,color:C.green,background:C.greenFaint,padding:"3px 6px",borderRadius:3}}>
                ✓ Decision made: {popupCity.decision.choice?.label}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   § 6  BANKRUPTCY RISK OVERLAY
═══════════════════════════════════════════════════════════════ */
function BankruptcyAlert({ cash, z, budget, onDismiss }) {
  const bankrupt = cash < 0 || z < Z_BANKRUPT;
  const atRisk   = !bankrupt && (cash < budget*0.15 || z < 1.5);
  if (!bankrupt && !atRisk) return null;
  const col = bankrupt ? C.red : C.amber;
  return(
    <div style={{position:"fixed",inset:0,zIndex:800,background:`rgba(10,0,0,${bankrupt?0.92:0.0})`,
      pointerEvents:bankrupt?"all":"none",display:"flex",alignItems:"flex-end",justifyContent:"center",padding:16}}>
      <div style={{background:bankrupt?C.redFaint:C.amberFaint,border:`2px solid ${col}`,borderRadius:12,
        padding:"16px 20px",maxWidth:520,width:"100%",animation:"crisisIn 0.4s ease",pointerEvents:"all",
        boxShadow:`0 0 40px ${col}44`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
          <div>
            <div style={{fontFamily:F.display,fontSize:20,color:col,letterSpacing:2,fontWeight:700,marginBottom:4}}>
              {bankrupt?"🚨 BANKRUPTCY TRIGGERED":"⚠️ BANKRUPTCY RISK — CRITICAL THRESHOLD"}
            </div>
            <div style={{fontFamily:F.ui,fontSize:12,color:C.text,lineHeight:1.7}}>
              {bankrupt&&cash<0  && `Cash balance has gone negative: ${fmt$(cash)}. The brewery cannot service its obligations.`}
              {bankrupt&&z<Z_BANKRUPT && ` Altman Z-Score: ${z.toFixed(2)} — below the 1.23 distress threshold. Financial collapse imminent.`}
              {atRisk&&cash<budget*0.15 && `Cash reserves at ${fmt$(cash)} — only ${((cash/budget)*100).toFixed(0)}% of starting budget. `}
              {atRisk&&z<1.5 && `Z-Score at ${z.toFixed(2)} — approaching the 1.23 bankruptcy trigger. `}
              {atRisk && "Immediate corrective action required."}
            </div>
            <div style={{marginTop:8,display:"flex",gap:8,flexWrap:"wrap"}}>
              {[
                {l:"Cash",v:fmt$(cash),c:cash<0?C.red:cash<budget*0.2?C.amber:C.green},
                {l:"Z-Score",v:z.toFixed(2),c:z<Z_BANKRUPT?C.red:z<1.5?C.amber:C.green},
                {l:"Budget %",v:`${Math.max(0,(cash/budget*100)).toFixed(0)}%`,c:cash<budget*0.2?C.red:C.green},
              ].map(x=>(
                <div key={x.l} style={{background:C.panel,padding:"5px 10px",borderRadius:5,textAlign:"center"}}>
                  <div style={{fontFamily:F.mono,fontSize:13,fontWeight:700,color:x.c}}>{x.v}</div>
                  <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.l}</div>
                </div>
              ))}
            </div>
          </div>
          {!bankrupt&&<button onClick={onDismiss} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"5px 10px",borderRadius:5,fontFamily:F.mono,fontSize:10,cursor:"pointer",flexShrink:0}}>Dismiss</button>}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   § 7  EXPANDABLE FAN CHART  (click to fullscreen)
═══════════════════════════════════════════════════════════════ */
function FanChart({ bandData, strategies, hovStrategy, setHovStrategy, crisisWeeks=[], W=560, H=220, expanded=false }) {
  const p={t:16,r:14,b:32,l:62};
  const iW=W-p.l-p.r, iH=H-p.t-p.b;
  if (!bandData||!Object.keys(bandData).length) return <div style={{height:H,display:"flex",alignItems:"center",justifyContent:"center",color:C.textDim,fontFamily:F.mono,fontSize:11}}>Run simulation to see chart</div>;

  const allVals=Object.values(bandData).flatMap(r=>r.flatMap(d=>[d.p5,d.p95]));
  const minY=Math.min(...allVals,-5000), maxY=Math.max(...allVals,BUDGET*1.2);
  const weeks=Object.values(bandData)[0].length;
  const scX=i=>(i/(weeks-1))*iW;
  const scY=v=>iH-cl((v-minY)/(maxY-minY),0,1)*iH;
  const poly=(data,lo,hi)=>[...data.map((d,i)=>`${scX(i)},${scY(d[hi])}`),...data.slice().reverse().map((d,i)=>`${scX(weeks-1-i)},${scY(d[lo])}`)].join(" ");
  const line=(data,k)=>data.map((d,i)=>`${i===0?"M":"L"}${scX(i)},${scY(d[k])}`).join(" ");

  return(
    <svg width={W} height={H} style={{display:"block"}}>
      <g transform={`translate(${p.l},${p.t})`}>
        {/* Zero line */}
        <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1.2} strokeDasharray="4,3" opacity={0.7}/>
        <text x={iW+2} y={scY(0)+4} fill={C.red} fontSize={8} fontFamily={F.mono}>$0</text>
        {/* Budget line */}
        <line x1={0} y1={scY(BUDGET)} x2={iW} y2={scY(BUDGET)} stroke={C.blue} strokeWidth={0.8} strokeDasharray="3,2" opacity={0.4}/>
        <text x={-4} y={scY(BUDGET)+4} textAnchor="end" fill={C.blue} fontSize={7} fontFamily={F.mono}>{fmt$(BUDGET)}</text>
        {/* Y-axis gridlines */}
        {[0,0.25,0.5,0.75,1.0].map(f=>{
          const v=minY+(maxY-minY)*f;
          return <g key={f}>
            <line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.5} opacity={0.6}/>
            <text x={-4} y={scY(v)+4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>{fmt$(v)}</text>
          </g>;
        })}
        {/* Crisis markers */}
        {crisisWeeks.map(w=><g key={w}>
          <line x1={scX(w)} y1={0} x2={scX(w)} y2={iH} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.5}/>
          <text x={scX(w)} y={-4} textAnchor="middle" fill={C.red} fontSize={9}>⚡</text>
        </g>)}
        {/* Strategy bands */}
        {Object.entries(bandData).map(([sid,data])=>{
          const s=STRATEGY_ORDERS[sid]||{color:C.blue};
          const isHov=hovStrategy===sid;
          const faded=hovStrategy&&!isHov;
          return(
            <g key={sid} opacity={faded?0.15:1} style={{transition:"opacity 0.18s",cursor:"pointer"}}
              onMouseEnter={()=>setHovStrategy(sid)} onMouseLeave={()=>setHovStrategy(null)}>
              <polygon points={poly(data,"p5","p95")} fill={s.color} fillOpacity={0.05}/>
              <polygon points={poly(data,"p25","p75")} fill={s.color} fillOpacity={0.12}/>
              <path d={line(data,"p50")} fill="none" stroke={s.color} strokeWidth={isHov?3:2} strokeLinejoin="round"/>
            </g>
          );
        })}
        {/* X axis ticks */}
        {Array.from({length:weeks},(_,i)=>i%(Math.ceil(weeks/8))===0&&(
          <text key={i} x={scX(i)} y={iH+20} textAnchor="middle" fill={C.textDim} fontSize={8} fontFamily={F.mono}>W{i}</text>
        ))}
        {/* Bankruptcy zone */}
        {scY(0)<iH&&<rect x={0} y={scY(0)} width={iW} height={iH-scY(0)} fill={C.red} opacity={0.04} rx={2}/>}
      </g>
    </svg>
  );
}

function ExpandableFanChart({ bandData, crisisWeeks=[], strategyIds=[] }) {
  const [expanded, setExpanded]         = useState(false);
  const [hovStrategy, setHovStrategy]   = useState(null);
  const [selectedStrat, setSelectedStrat] = useState(null);

  const legend = strategyIds.map(sid=>{
    const s=STRATEGY_ORDERS[sid];
    const d=bandData[sid];
    if (!s||!d) return null;
    return(
      <div key={sid} style={{display:"flex",gap:6,alignItems:"center",cursor:"pointer",
        opacity:hovStrategy&&hovStrategy!==sid?0.35:1,transition:"opacity 0.15s"}}
        onMouseEnter={()=>setHovStrategy(sid)} onMouseLeave={()=>setHovStrategy(null)}
        onClick={()=>setSelectedStrat(selectedStrat===sid?null:sid)}>
        <div style={{width:20,height:3,background:s.color,borderRadius:1}}/>
        <span style={{fontSize:9,fontFamily:F.mono,color:selectedStrat===sid?s.color:C.textDim}}>{s.icon} {s.label}</span>
      </div>
    );
  }).filter(Boolean);

  const content=(W,H)=>(
    <div style={{background:C.panel,borderRadius:10,padding:"12px 14px"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
        <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>{legend}</div>
        <div style={{display:"flex",gap:5,alignItems:"center"}}>
          <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>Scroll to zoom map · Click ⤢ to expand chart</div>
          <button onClick={()=>setExpanded(!expanded)} style={{background:C.panel2,border:`1px solid ${C.borderHi}`,color:C.textDim,padding:"3px 8px",borderRadius:4,fontFamily:F.mono,fontSize:9,cursor:"pointer"}}>⤢</button>
        </div>
      </div>
      <FanChart bandData={bandData} hovStrategy={hovStrategy} setHovStrategy={setHovStrategy} crisisWeeks={crisisWeeks} W={W} H={H} expanded={expanded}/>
      {/* Selected strategy KPIs */}
      {selectedStrat&&bandData[selectedStrat]&&(()=>{
        const d=bandData[selectedStrat], last=d[d.length-1], s=STRATEGY_ORDERS[selectedStrat];
        return(
          <div style={{marginTop:10,display:"flex",gap:8,flexWrap:"wrap"}}>
            {[{l:"Median End",v:fmt$(last?.p50??0)},{l:"5th %ile",v:fmt$(last?.p5??0)},{l:"95th %ile",v:fmt$(last?.p95??0)}].map(x=>(
              <div key={x.l} style={{background:C.panel2,borderRadius:5,padding:"5px 9px"}}>
                <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:s.color}}>{x.v}</div>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.l}</div>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );

  return(
    <>
      {content(560, 200)}
      {expanded&&(
        <div style={{position:"fixed",inset:0,zIndex:700,background:"rgba(2,4,8,0.93)",backdropFilter:"blur(6px)",display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
          <div style={{background:C.surface,border:`1px solid ${C.borderHi}`,borderRadius:14,padding:"20px 22px",width:"100%",maxWidth:900}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}>
              <div style={{fontFamily:F.display,fontSize:18,letterSpacing:2,color:C.textBright}}>CASH TRAJECTORY — FULL ANALYSIS</div>
              <button onClick={()=>setExpanded(false)} style={{background:C.panel2,border:`1px solid ${C.border}`,color:C.textDim,padding:"6px 14px",borderRadius:6,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>✕ Close</button>
            </div>
            <div style={{display:"flex",gap:14,marginBottom:12,flexWrap:"wrap"}}>{legend}</div>
            <FanChart bandData={bandData} hovStrategy={hovStrategy} setHovStrategy={setHovStrategy} crisisWeeks={crisisWeeks} W={820} H={340} expanded={true}/>
            <div style={{marginTop:12,display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:10}}>
              {strategyIds.map(sid=>{
                const s=STRATEGY_ORDERS[sid], d=bandData[sid];
                if(!s||!d) return null;
                const last=d[d.length-1]||{};
                return(
                  <div key={sid} style={{background:C.panel,border:`1px solid ${s.color}44`,borderRadius:8,padding:"10px 12px"}}>
                    <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:s.color,marginBottom:8}}>{s.icon} {s.label}</div>
                    {[{l:"Median",v:fmt$(last.p50??0)},{l:"VaR 5%",v:fmt$(last.p5??0)},{l:"Upside 95%",v:fmt$(last.p95??0)},{l:"EOQ kegs",v:RECS.kegs.eoq},{l:"EOQ bottles",v:RECS.bottles.eoq}].map(x=>(
                      <div key={x.l} style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                        <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>{x.l}</span>
                        <span style={{fontSize:10,fontFamily:F.mono,color:C.text,fontWeight:600}}>{x.v}</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════
   § 8  STRATEGY SIMULATOR POPUP
═══════════════════════════════════════════════════════════════ */
function StrategySimPopup({ gameState, onClose }) {
  const { cash, z, week, role, shockWeeks=[] } = gameState;
  const [selected,   setSelected]   = useState(["conservative","balanced","aggressive"]);
  const [customK,    setCustomK]    = useState(RECS.kegs.eoq);
  const [customB,    setCustomB]    = useState(RECS.bottles.eoq);
  const [results,    setResults]    = useState({});
  const [running,    setRunning]    = useState(false);
  const [progress,   setProgress]   = useState(0);
  const [activeTab,  setActiveTab]  = useState("chart");
  const [hovStrat,   setHovStrat]   = useState(null);
  const [expandOpen, setExpandOpen] = useState(false);
  const remainingWeeks = Math.max(1, role.weeks - week);

  const runSims = ()=>{
    setRunning(true); setProgress(0); setResults({});
    const sids=[...selected]; const res={}; let i=0;
    const next=()=>{
      if(i>=sids.length){setResults(res);setRunning(false);setProgress(100);return;}
      const sid=sids[i];
      const oK=sid==="custom"?customK:STRATEGY_ORDERS[sid]?.kegs||RECS.kegs.eoq;
      const oB=sid==="custom"?customB:STRATEGY_ORDERS[sid]?.bottles||RECS.bottles.eoq;
      const r=runMC({orderKegs:oK,orderBottles:oB,initialZ:z,serviceLevel:0.95,weeks:remainingWeeks,runs:120,shockWeeks});
      res[sid]=r.bandData; setProgress(Math.round((i+1)/sids.length*100));
      i++; setTimeout(next,80);
    };
    setTimeout(next,100);
  };

  const bandData={};
  Object.entries(results).forEach(([sid,bd])=>bandData[sid]=bd);
  const crisisWeeks=(role.crisisSchedule||[]).filter(c=>c.w>week).map(c=>c.w-week);

  return(
    <div style={{position:"fixed",inset:0,zIndex:500,background:"rgba(3,5,10,0.88)",backdropFilter:"blur(5px)",display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:C.surface,border:`1px solid ${C.borderHi}`,borderRadius:16,width:"100%",maxWidth:960,maxHeight:"90vh",overflowY:"auto",display:"flex",flexDirection:"column"}}>
        {/* Header */}
        <div style={{padding:"14px 20px",borderBottom:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0,background:`linear-gradient(135deg,${C.panel},${C.surface})`}}>
          <div>
            <div style={{fontFamily:F.display,fontSize:22,fontWeight:700,color:C.textBright,letterSpacing:2}}>STRATEGY SIMULATION ENGINE</div>
            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,marginTop:2,letterSpacing:1.5}}>
              120 MONTE CARLO RUNS · {remainingWeeks} REMAINING WEEKS · EOQ-BASED ORDERING · REAL Z={z.toFixed(2)}
            </div>
          </div>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            <div style={{background:C.panel,borderRadius:6,padding:"6px 12px",fontFamily:F.mono,fontSize:10,color:C.textDim}}>
              Cash: <span style={{color:cash>0?C.green:C.red,fontWeight:700}}>{fmt$(cash)}</span>
            </div>
            <button onClick={onClose} style={{background:C.panel2,border:`1px solid ${C.border}`,color:C.textDim,padding:"7px 14px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>✕</button>
          </div>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"260px 1fr",flex:1,overflow:"hidden"}}>
          {/* Left config */}
          <div style={{borderRight:`1px solid ${C.border}`,padding:"14px 12px",display:"flex",flexDirection:"column",gap:8,overflowY:"auto"}}>
            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2}}>SELECT STRATEGIES</div>
            {["conservative","balanced","aggressive","custom"].map(sid=>{
              const s=STRATEGY_ORDERS[sid]; const active=selected.includes(sid);
              return(
                <div key={sid} onClick={()=>setSelected(p=>active?p.filter(x=>x!==sid):[...p,sid])}
                  style={{background:active?`${s.color}12`:C.panel,border:`1.5px solid ${active?s.color:C.border}`,borderRadius:9,padding:"10px 12px",cursor:"pointer",transition:"all 0.14s"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <div style={{display:"flex",gap:7,alignItems:"center"}}>
                      <span style={{fontSize:17}}>{s.icon}</span>
                      <div>
                        <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:active?s.color:C.textDim}}>{s.label}</div>
                        <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginTop:1}}>Kegs:{sid==="custom"?customK:s.kegs} · Btl:{sid==="custom"?customB:s.bottles}</div>
                      </div>
                    </div>
                    <div style={{width:16,height:16,borderRadius:3,background:active?s.color:C.border,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,color:"#fff",flexShrink:0}}>{active?"✓":""}</div>
                  </div>
                  {sid==="custom"&&active&&(
                    <div onClick={e=>e.stopPropagation()} style={{marginTop:8,display:"flex",flexDirection:"column",gap:6}}>
                      <div>
                        <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginBottom:2}}>KEGS ORDER QTY: <span style={{color:s.color}}>{customK}</span> (EOQ={RECS.kegs.eoq})</div>
                        <input type="range" min={50} max={600} value={customK} onChange={e=>setCustomK(+e.target.value)} style={{width:"100%",accentColor:s.color}}/>
                      </div>
                      <div>
                        <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginBottom:2}}>BOTTLES ORDER QTY: <span style={{color:s.color}}>{customB}</span> (EOQ={RECS.bottles.eoq})</div>
                        <input type="range" min={200} max={3000} value={customB} onChange={e=>setCustomB(+e.target.value)} style={{width:"100%",accentColor:s.color}}/>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <button onClick={runSims} disabled={running||selected.length===0}
              style={{marginTop:4,background:running?C.panel:C.blueD,color:running?C.textDim:"#fff",border:`1px solid ${running?C.border:C.blue}`,padding:"9px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:running?"not-allowed":"pointer",fontWeight:700,letterSpacing:1}}>
              {running?`SIMULATING… ${progress}%`:"▶ RUN SIMULATION"}
            </button>
            {running&&<div style={{height:3,background:C.border,borderRadius:2}}><div style={{height:"100%",width:`${progress}%`,background:`linear-gradient(90deg,${C.blue},${C.teal})`,borderRadius:2,transition:"width 0.1s"}}/></div>}

            {/* Recommendations box */}
            <div style={{background:C.panel2,borderRadius:7,padding:"10px 12px",marginTop:4}}>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:6}}>ANALYTICAL RECOMMENDATIONS</div>
              {[
                {l:"Kegs EOQ",  v:RECS.kegs.eoq,    c:C.amber},
                {l:"Kegs SS",   v:RECS.kegs.ss,     c:C.amber},
                {l:"Kegs ROP",  v:RECS.kegs.rop,    c:C.amber},
                {l:"Btl EOQ",   v:RECS.bottles.eoq, c:C.blue},
                {l:"Btl SS",    v:RECS.bottles.ss,  c:C.blue},
                {l:"Btl ROP",   v:RECS.bottles.rop, c:C.blue},
              ].map(x=>(
                <div key={x.l} style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                  <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>{x.l}</span>
                  <span style={{fontSize:10,fontFamily:F.mono,color:x.c,fontWeight:700}}>{x.v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right charts */}
          <div style={{padding:"14px 16px",overflowY:"auto"}}>
            {Object.keys(results).length===0&&!running&&(
              <div style={{height:300,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:10,opacity:0.5}}>
                <div style={{fontSize:40}}>📊</div>
                <div style={{fontFamily:F.mono,fontSize:12,color:C.textDim,textAlign:"center"}}>Configure strategies and click Run<br/>to generate Monte Carlo trajectories</div>
              </div>
            )}
            {running&&(
              <div style={{height:300,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:12}}>
                <div style={{fontSize:36}}>⚙️</div>
                <div style={{fontFamily:F.display,fontSize:20,color:C.blue,letterSpacing:2}}>RUNNING {progress}%</div>
                <div style={{fontFamily:F.mono,fontSize:10,color:C.textDim}}>120 Monte Carlo runs · Box-Muller demand sampling · Hops-gated production</div>
                <div style={{width:280,height:3,background:C.border,borderRadius:2}}><div style={{height:"100%",width:`${progress}%`,background:`linear-gradient(90deg,${C.blue},${C.teal})`,borderRadius:2}}/></div>
              </div>
            )}
            {Object.keys(results).length>0&&(
              <div>
                {/* Tab bar */}
                <div style={{display:"flex",gap:2,marginBottom:14,background:C.panel,borderRadius:7,padding:3}}>
                  {[["chart","📈 Fan Chart"],["bars","📊 Comparison"],["table","📋 Data Table"]].map(([id,lbl])=>(
                    <button key={id} onClick={()=>setActiveTab(id)}
                      style={{flex:1,padding:"6px 8px",background:activeTab===id?C.panel2:"transparent",border:`1px solid ${activeTab===id?C.borderHi:"transparent"}`,borderRadius:5,color:activeTab===id?C.textBright:C.textDim,fontFamily:F.mono,fontSize:10,cursor:"pointer",transition:"all 0.12s"}}>
                      {lbl}
                    </button>
                  ))}
                </div>

                {activeTab==="chart"&&<ExpandableFanChart bandData={bandData} crisisWeeks={crisisWeeks} strategyIds={Object.keys(results)}/>}

                {activeTab==="bars"&&(
                  <div style={{display:"flex",flexDirection:"column",gap:9}}>
                    {[
                      {k:"median",  l:"Median End Cash",   fmt:v=>fmt$(v), better:"max"},
                      {k:"var95",   l:"VaR 5th%ile",       fmt:v=>fmt$(v), better:"max"},
                      {k:"pBankrupt",l:"Bankruptcy Risk",  fmt:v=>`${(v*100).toFixed(0)}%`, better:"min"},
                      {k:"avgKegsSold",l:"Avg Kegs Sold",  fmt:v=>v.toFixed(0), better:"max"},
                      {k:"avgBottlesSold",l:"Avg Btl Sold",fmt:v=>v.toFixed(0), better:"max"},
                    ].map(row=>{
                      const mcResults=Object.fromEntries(Object.keys(results).map(sid=>{
                        const oK=sid==="custom"?customK:STRATEGY_ORDERS[sid]?.kegs||RECS.kegs.eoq;
                        const oB=sid==="custom"?customB:STRATEGY_ORDERS[sid]?.bottles||RECS.bottles.eoq;
                        // recompute single MC for metrics
                        return [sid,null];
                      }));
                      // Use band data last-week p50 as proxy
                      const vals=Object.entries(results).map(([sid,bd])=>({sid,v:bd[bd.length-1]?.p50||0}));
                      const extreme=row.better==="min"?Math.min(...vals.map(x=>x.v)):Math.max(...vals.map(x=>x.v));
                      return(
                        <div key={row.k} style={{background:C.panel2,borderRadius:7,padding:"10px 13px"}}>
                          <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1,marginBottom:7}}>{row.l}</div>
                          {vals.map(({sid,v})=>{
                            const s=STRATEGY_ORDERS[sid];
                            const allV=vals.map(x=>x.v); const minV=Math.min(...allV), maxV=Math.max(...allV);
                            const bar=maxV===minV?0.5:(v-minV)/(maxV-minV);
                            return(
                              <div key={sid} style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
                                <div style={{width:80,fontSize:9,fontFamily:F.mono,color:s.color,flexShrink:0}}>{s.icon} {s.label}</div>
                                <div style={{flex:1,height:12,background:C.border,borderRadius:2,overflow:"hidden"}}>
                                  <div style={{height:"100%",width:`${bar*100}%`,background:s.color,opacity:0.85}}/>
                                </div>
                                <div style={{width:60,textAlign:"right",fontSize:10,fontFamily:F.mono,color:C.text}}>{row.fmt(v)}</div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeTab==="table"&&(
                  <div style={{background:C.panel,borderRadius:9,overflow:"hidden"}}>
                    <table style={{width:"100%",borderCollapse:"collapse",fontFamily:F.mono,fontSize:10}}>
                      <thead><tr style={{background:C.panel2}}>
                        <th style={{padding:"8px 12px",textAlign:"left",color:C.textDim,fontSize:9,letterSpacing:1}}>METRIC</th>
                        {Object.keys(results).map(sid=>{const s=STRATEGY_ORDERS[sid];return<th key={sid} style={{padding:"8px 10px",textAlign:"center",color:s.color}}>{s.icon} {s.label}</th>;})}
                      </tr></thead>
                      <tbody>
                        {[
                          {l:"EOQ Kegs",   f:sid=>STRATEGY_ORDERS[sid]?.kegs??"-"},
                          {l:"EOQ Bottles",f:sid=>STRATEGY_ORDERS[sid]?.bottles??"-"},
                          {l:"Median Cash",f:sid=>{ const bd=results[sid]; return fmt$(bd[bd.length-1]?.p50||0); }},
                          {l:"5th %ile",   f:sid=>{ const bd=results[sid]; return fmt$(bd[bd.length-1]?.p5||0); }},
                          {l:"95th %ile",  f:sid=>{ const bd=results[sid]; return fmt$(bd[bd.length-1]?.p95||0); }},
                        ].map(row=>(
                          <tr key={row.l} style={{borderTop:`1px solid ${C.border}`}}>
                            <td style={{padding:"7px 12px",color:C.textDim,fontSize:9}}>{row.l}</td>
                            {Object.keys(results).map(sid=>(
                              <td key={sid} style={{padding:"7px 10px",textAlign:"center",color:C.text}}>{row.f(sid)}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Insight */}
                <div style={{marginTop:12,background:`${C.teal}0A`,border:`1px solid ${C.teal}28`,borderRadius:7,padding:"10px 13px"}}>
                  <div style={{fontSize:9,fontFamily:F.mono,color:C.teal,letterSpacing:1,marginBottom:4}}>▸ ANALYTICAL INSIGHT</div>
                  <div style={{fontSize:11,fontFamily:F.ui,color:C.text,lineHeight:1.7}}>
                    EOQ for kegs = <strong style={{color:C.amber}}>{RECS.kegs.eoq} units</strong> (ROP={RECS.kegs.rop}, SS={RECS.kegs.ss}).
                    EOQ for bottles = <strong style={{color:C.blue}}>{RECS.bottles.eoq} units</strong> (ROP={RECS.bottles.rop}, SS={RECS.bottles.ss}).
                    Conservative strategy orders at 1.5× EOQ — higher holding cost but lower stockout risk under disruptions.
                    Aggressive orders at 0.65× EOQ — maximises revenue in calm periods; fragile under crisis shocks.
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   § 9  EVENT CHOICE ANALYSIS
═══════════════════════════════════════════════════════════════ */
function EventChoiceAnalysis({ event, cash, z, roleWeeks, currentWeek, onClose }) {
  const [results, setResults] = useState(null);
  const remaining = Math.max(4, roleWeeks - currentWeek);

  useEffect(()=>{
    const res={};
    event.options.forEach(opt=>{
      const adjCash = cash - (opt.cost>0?opt.cost:0) + (opt.cost<0?Math.abs(opt.cost):0);
      const adjZ    = cl(z + opt.zDelta, 0.5, 4.0);
      // Shock weeks determined by option
      const shockWeeks = (opt.shockWeeks||[]).map(s=>s);
      const r = runMC({ orderKegs:RECS.kegs.eoq, orderBottles:RECS.bottles.eoq, initialZ:adjZ,
        weeks:Math.min(remaining,16), runs:100, shockWeeks });
      res[opt.id]={...r,adjCash,adjZ,opt};
    });
    setResults(res);
  },[event, cash, z, roleWeeks, currentWeek]);

  const optColors=[C.green,C.amber,C.red,C.blue,C.purple];
  const W=460,H=160,p2={t:10,r:10,b:20,l:50};
  const iW=W-p2.l-p2.r,iH=H-p2.t-p2.b;

  const renderFan=()=>{
    if(!results) return null;
    const weeks=Math.min(remaining,16)+1;
    const allV=Object.values(results).flatMap(r=>r.bandData.flatMap(d=>[d.p5,d.p95]));
    const minY=Math.min(...allV,-5000), maxY=Math.max(...allV,BUDGET*1.1);
    const scX=i=>(i/(weeks-1))*iW, scY=v=>iH-cl((v-minY)/(maxY-minY),0,1)*iH;
    return(
      <svg width={W} height={H} style={{display:"block"}}>
        <g transform={`translate(${p2.l},${p2.t})`}>
          <line x1={0} y1={scY(0)} x2={iW} y2={scY(0)} stroke={C.red} strokeWidth={1} strokeDasharray="3,2" opacity={0.6}/>
          {[0,0.5,1].map(f=>{
            const v=minY+(maxY-minY)*f;
            return<g key={f}><line x1={0} y1={scY(v)} x2={iW} y2={scY(v)} stroke={C.border} strokeWidth={0.4}/>
              <text x={-4} y={scY(v)+4} textAnchor="end" fill={C.textDim} fontSize={8} fontFamily={F.mono}>{fmt$(v)}</text></g>;
          })}
          {event.options.map((opt,idx)=>{
            const r=results[opt.id]; if(!r) return null;
            const col=optColors[idx%optColors.length];
            const data=r.bandData.slice(0,weeks);
            const line=k=>data.map((d,i)=>`${i===0?"M":"L"}${scX(i)},${scY(d[k])}`).join(" ");
            const poly=(lo,hi)=>[...data.map((d,i)=>`${scX(i)},${scY(d[hi])}`),...data.slice().reverse().map((d,i)=>`${scX(weeks-1-i)},${scY(d[lo])}`)].join(" ");
            return(
              <g key={opt.id}>
                <polygon points={poly("p25","p75")} fill={col} fillOpacity={0.10}/>
                <path d={line("p50")} fill="none" stroke={col} strokeWidth={2} strokeLinejoin="round"/>
              </g>
            );
          })}
          {Array.from({length:weeks},(_,i)=>i%4===0&&(
            <text key={i} x={scX(i)} y={iH+14} textAnchor="middle" fill={C.textDim} fontSize={8} fontFamily={F.mono}>+{i}w</text>
          ))}
        </g>
      </svg>
    );
  };

  return(
    <div style={{position:"fixed",inset:0,zIndex:600,background:"rgba(2,4,8,0.90)",backdropFilter:"blur(5px)",display:"flex",alignItems:"center",justifyContent:"center",padding:14}}>
      <div style={{background:C.surface,border:`2px solid ${event.color||C.amber}`,borderRadius:14,width:"100%",maxWidth:780,maxHeight:"88vh",overflowY:"auto"}}>
        <div style={{background:`linear-gradient(135deg,${(event.color||C.amber)}18,transparent)`,borderBottom:`1px solid ${(event.color||C.amber)}44`,padding:"13px 18px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div>
            <div style={{fontFamily:F.display,fontSize:18,color:C.textBright,letterSpacing:1.5}}>{event.icon} {event.title?.toUpperCase()} — DECISION ANALYSIS</div>
            <div style={{fontSize:9,fontFamily:F.mono,color:event.color||C.amber,letterSpacing:1,marginTop:2}}>
              {Math.min(remaining,16)}-WEEK FORWARD SIMULATION · 100 MC RUNS PER OPTION · REAL CASH {fmt$(cash)} Z={z.toFixed(2)}
            </div>
          </div>
          <button onClick={onClose} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"5px 12px",borderRadius:5,fontFamily:F.mono,fontSize:10,cursor:"pointer"}}>✕</button>
        </div>
        <div style={{padding:"14px 18px"}}>
          {!results?(
            <div style={{textAlign:"center",padding:"32px 0"}}>
              <div style={{fontSize:28,marginBottom:8}}>🔬</div>
              <div style={{fontFamily:F.mono,color:C.textDim,fontSize:11}}>Simulating decision outcomes via Box-Muller sampling…</div>
            </div>
          ):(
            <>
              {/* Fan overlay */}
              <div style={{background:C.panel,borderRadius:9,padding:"11px 13px",marginBottom:12}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:7}}>CASH TRAJECTORY BY DECISION (MEDIAN + IQR)</div>
                <div style={{display:"flex",gap:10,marginBottom:8,flexWrap:"wrap"}}>
                  {event.options.map((opt,idx)=>(
                    <div key={opt.id} style={{display:"flex",gap:5,alignItems:"center"}}>
                      <div style={{width:16,height:3,background:optColors[idx%optColors.length],borderRadius:1}}/>
                      <span style={{fontSize:9,fontFamily:F.mono,color:optColors[idx%optColors.length]}}>{opt.icon} {opt.label}</span>
                    </div>
                  ))}
                </div>
                {renderFan()}
              </div>
              {/* Option cards */}
              <div style={{display:"grid",gridTemplateColumns:`repeat(${Math.min(event.options.length,3)},1fr)`,gap:9,marginBottom:12}}>
                {event.options.map((opt,idx)=>{
                  const col=optColors[idx%optColors.length], r=results[opt.id];
                  const isChosen=event.chosenId===opt.id;
                  const bd=r?.bandData;
                  const last=bd?bd[bd.length-1]:null;
                  return(
                    <div key={opt.id} style={{background:isChosen?`${col}14`:C.panel2,border:`1.5px solid ${isChosen?col:C.border}`,borderRadius:9,padding:"11px 13px"}}>
                      {isChosen&&<div style={{fontSize:8,fontFamily:F.mono,color:col,marginBottom:4,letterSpacing:1}}>✓ CHOSEN</div>}
                      <div style={{fontSize:20,marginBottom:5}}>{opt.icon}</div>
                      <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:col,marginBottom:7}}>{opt.label}</div>
                      <div style={{fontSize:9,fontFamily:F.ui,color:C.textDim,marginBottom:7,lineHeight:1.5}}>{opt.desc}</div>
                      {[
                        {l:"Upfront Cost",v:opt.cost===0?"Free":opt.cost<0?`+${fmt$(Math.abs(opt.cost))}`:fmt$(opt.cost),c:opt.cost>0?C.red:opt.cost<0?C.green:C.textDim},
                        {l:"Z Impact",   v:`${opt.zDelta>=0?"+":""}${opt.zDelta.toFixed(2)}`,c:opt.zDelta>=0?C.green:C.red},
                        {l:"Shock Weeks",v:(opt.shockWeeks||[]).length===0?"None":`${(opt.shockWeeks||[]).length}wk`,c:(opt.shockWeeks||[]).length>1?C.red:C.amber},
                        {l:"Median +12w",v:last?fmt$(last.p50):"-",c:C.teal},
                        {l:"Bankruptcy%",v:r?`${(r.pBankrupt*100).toFixed(0)}%`:"-",c:r?.pBankrupt>0.3?C.red:r?.pBankrupt>0.1?C.amber:C.green},
                      ].map(x=>(
                        <div key={x.l} style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                          <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>{x.l}</span>
                          <span style={{fontSize:10,fontFamily:F.mono,color:x.c,fontWeight:600}}>{x.v}</span>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
              {/* Per-week impact table */}
              <div style={{background:C.panel,borderRadius:9,padding:"11px 13px"}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:8}}>WEEK-BY-WEEK MEDIAN CASH DIVERGENCE</div>
                <div style={{overflowX:"auto"}}>
                  <table style={{borderCollapse:"collapse",fontFamily:F.mono,fontSize:9,minWidth:420}}>
                    <thead><tr>
                      <th style={{padding:"5px 9px",textAlign:"left",color:C.textDim,borderBottom:`1px solid ${C.border}`}}>OPTION</th>
                      {Array.from({length:Math.min(8,remaining)},(_,i)=>(
                        <th key={i} style={{padding:"5px 7px",textAlign:"center",color:C.textDim,borderBottom:`1px solid ${C.border}`}}>+{i+1}w</th>
                      ))}
                    </tr></thead>
                    <tbody>{event.options.map((opt,idx)=>{
                      const col=optColors[idx%optColors.length], r=results[opt.id];
                      return(
                        <tr key={opt.id}>
                          <td style={{padding:"5px 9px",color:col,fontWeight:600,whiteSpace:"nowrap"}}>{opt.icon} {opt.label}</td>
                          {Array.from({length:Math.min(8,remaining)},(_,i)=>{
                            const v=r?.bandData[i+1]?.p50||0;
                            const base=Object.values(results)[0]?.bandData[i+1]?.p50||v;
                            const diff=v-base;
                            return<td key={i} style={{padding:"5px 7px",textAlign:"center",color:Math.abs(diff)<500?C.text:diff>0?C.green:C.red,background:diff>5000?`${C.green}08`:diff<-5000?`${C.red}08`:"transparent"}}>{fmt$(v)}</td>;
                          })}
                        </tr>
                      );
                    })}</tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   § 10  GAMEPLAY COMPONENTS
═══════════════════════════════════════════════════════════════ */
function CrisisCard({ crisis, onDecision, cash, z, role, week, roleWeeks }) {
  const [chosen,      setChosen]      = useState(null);
  const [showAnalysis,setShowAnalysis]= useState(false);
  const [hov,         setHov]         = useState(null);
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
            <div style={{display:"flex",gap:7,marginTop:7,flexWrap:"wrap"}}>
              <span style={{fontSize:10,fontFamily:F.mono,color:opt?.cost>0?C.red:opt?.cost<0?C.green:C.textDim,background:C.panel,padding:"2px 7px",borderRadius:3}}>
                {opt?.cost===0?"No cost":opt?.cost>0?`−${fmt$(opt.cost)}`:`+${fmt$(Math.abs(opt.cost))}`}
              </span>
              <span style={{fontSize:10,fontFamily:F.mono,color:opt?.zDelta>=0?C.green:C.red,background:C.panel,padding:"2px 7px",borderRadius:3}}>ζ {opt?.zDelta>=0?"+":""}{opt?.zDelta?.toFixed(2)}</span>
              {(opt?.shockWeeks||[]).length>0&&<span style={{fontSize:10,fontFamily:F.mono,color:C.orange,background:C.panel,padding:"2px 7px",borderRadius:3}}>⚡ {opt.shockWeeks.length}wk disruption</span>}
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
        <div style={{background:`linear-gradient(135deg,${col}20,${col}08)`,borderBottom:`1px solid ${col}44`,padding:"10px 13px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            <span style={{fontSize:20}}>{crisis.icon}</span>
            <div>
              <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:C.textBright}}>{crisis.title}</div>
              <div style={{fontSize:8,fontFamily:F.mono,color:col,letterSpacing:1}}>{crisis.type?.toUpperCase()} · ⏸ PAUSED W{week}</div>
            </div>
          </div>
          <button onClick={()=>setShowAnalysis(true)} style={{background:`${C.blue}22`,border:`1px solid ${C.blue}55`,color:C.blue,padding:"4px 9px",borderRadius:4,fontFamily:F.mono,fontSize:8,cursor:"pointer",fontWeight:700}}>📊 Simulate All Options</button>
        </div>
        <div style={{padding:"10px 13px 0"}}>
          <p style={{fontFamily:F.ui,fontSize:11,color:C.text,lineHeight:1.6,margin:"0 0 7px"}}>{crisis.story}</p>
          <div style={{background:`${col}10`,border:`1px solid ${col}28`,borderRadius:5,padding:"5px 8px",marginBottom:9}}>
            <span style={{fontSize:10,fontFamily:F.mono,color:col}}>⚡ {crisis.consequence}</span>
          </div>
        </div>
        <div style={{padding:"0 13px 13px",display:"flex",flexDirection:"column",gap:5}}>
          {crisis.options.map(opt=>(
            <button key={opt.id} onClick={()=>{setChosen(opt.id);onDecision(opt);}} onMouseEnter={()=>setHov(opt.id)} onMouseLeave={()=>setHov(null)}
              style={{background:hov===opt.id?C.panel2:C.panel,border:`1.5px solid ${hov===opt.id?C.borderHi:C.border}`,borderRadius:7,padding:"8px 11px",cursor:"pointer",textAlign:"left",transition:"all 0.11s",transform:hov===opt.id?"translateX(2px)":"none",width:"100%"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                <div style={{display:"flex",gap:7,alignItems:"flex-start",flex:1}}>
                  <span style={{fontSize:16,lineHeight:1}}>{opt.icon}</span>
                  <div>
                    <div style={{fontFamily:F.mono,fontSize:10,fontWeight:700,color:C.textBright,marginBottom:1}}>{opt.label}</div>
                    <div style={{fontFamily:F.ui,fontSize:9,color:C.textDim,lineHeight:1.4}}>{opt.desc}</div>
                    {(opt.shockWeeks||[]).length>0&&<div style={{fontSize:8,fontFamily:F.mono,color:C.orange,marginTop:2}}>⚡ {opt.shockWeeks.length}-week supply disruption</div>}
                  </div>
                </div>
                <div style={{marginLeft:8,textAlign:"right",flexShrink:0}}>
                  <div style={{fontSize:11,fontFamily:F.mono,color:opt.cost===0?C.textDim:opt.cost<0?C.green:C.red,fontWeight:700}}>{opt.cost===0?"Free":opt.cost<0?`+${fmt$(Math.abs(opt.cost))}`:fmt$(opt.cost)}</div>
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
  const col=event.color||C.amber;
  return(
    <div style={{background:C.panel2,border:`2px solid ${col}`,borderRadius:10,padding:"11px 13px",animation:"crisisIn 0.3s ease",marginBottom:7}}>
      <div style={{display:"flex",gap:8,alignItems:"flex-start",marginBottom:9}}>
        <span style={{fontSize:19}}>{event.icon}</span>
        <div style={{flex:1}}>
          <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:C.textBright,marginBottom:2}}>{event.title}</div>
          <div style={{fontFamily:F.ui,fontSize:10,color:C.text,lineHeight:1.5}}>{event.desc}</div>
          <div style={{display:"flex",gap:5,marginTop:4,flexWrap:"wrap"}}>
            {event.effect.revenue&&<span style={{fontSize:8,fontFamily:F.mono,color:C.green,background:C.greenFaint,padding:"1px 5px",borderRadius:2}}>+{fmt$(event.effect.revenue)}</span>}
            {event.effect.cost>0&&<span style={{fontSize:8,fontFamily:F.mono,color:C.red,background:C.redFaint,padding:"1px 5px",borderRadius:2}}>−{fmt$(event.effect.cost)}</span>}
            {event.effect.zDelta&&<span style={{fontSize:8,fontFamily:F.mono,color:event.effect.zDelta>=0?C.green:C.red,background:C.panel,padding:"1px 5px",borderRadius:2}}>ζ {event.effect.zDelta>=0?"+":""}{event.effect.zDelta?.toFixed(2)}</span>}
          </div>
        </div>
      </div>
      {event.type==="opportunity"?(
        <div style={{display:"flex",gap:6}}>
          <button onClick={()=>onAccept(event)} style={{flex:1,background:C.green,color:"#fff",border:"none",padding:"7px",borderRadius:5,fontFamily:F.mono,fontSize:10,fontWeight:700,cursor:"pointer"}}>✓ Accept</button>
          <button onClick={()=>onDecline(event)} style={{flex:1,background:C.panel,color:C.textDim,border:`1px solid ${C.border}`,padding:"7px",borderRadius:5,fontFamily:F.mono,fontSize:10,cursor:"pointer"}}>✕ Decline</button>
        </div>
      ):(
        <button onClick={()=>onDecline(event)} style={{width:"100%",background:C.panel,color:C.textDim,border:`1px solid ${C.border}`,padding:"6px",borderRadius:5,fontFamily:F.mono,fontSize:10,cursor:"pointer"}}>Acknowledge ↵</button>
      )}
    </div>
  );
}

function NewsTicker({ items }) {
  const [idx,setIdx]=useState(0); const [fade,setFade]=useState(true);
  useEffect(()=>{
    if(!items.length){ setIdx(0); setFade(true); return; }
    let fadeTimeout = null;
    const id=setInterval(()=>{
      setFade(false);
      fadeTimeout=setTimeout(()=>{
        setIdx(i=>(i+1)%items.length);
        setFade(true);
      },380);
    },4200);
    return()=>{
      clearInterval(id);
      if(fadeTimeout) clearTimeout(fadeTimeout);
    };
  },[items.length]);
  if(!items.length) return null;
  return(
    <div style={{background:C.panel2,borderBottom:`1px solid ${C.border}`,padding:"4px 16px",display:"flex",alignItems:"center",gap:9,overflow:"hidden"}}>
      <div style={{fontSize:8,fontFamily:F.mono,color:C.blue,letterSpacing:2,flexShrink:0,fontWeight:700}}>LIVE</div>
      <div style={{width:1,height:10,background:C.border}}/>
      <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,transition:"opacity 0.38s",opacity:fade?1:0,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>{items[idx]}</div>
    </div>
  );
}

const NEWS_POOL=[
  "Belgium CPI: +3.1% YoY · Hops futures up 8% on Chicago Mercantile Exchange",
  "Rotterdam Port Authority: Container dwell time +14% due to berth congestion",
  "Slovenian Ministry of Agriculture upgrades harvest forecast to record levels",
  "European Brewers Association: Belgian craft exports to Asia +28% YoY",
  "ECB holds rates at 4.25% · Euro strengthens against GBP and USD",
  "Red Sea shipping premiums +22% · Suez transits down 31% versus prior year",
  "Ghent City Council: Gentse Feesten projected 2.1M visitors this year",
  "SAP ERP vulnerability CVE-2025-8812 actively exploited — patch immediately",
  "Antwerp Port: Q4 throughput record 18.2M TEU · Expansion Phase 3 approved",
  "World Hop Report: Alpha acid futures at $11.40/kg — 18-month high",
  "Belgian energy grid: Doel 4 reactor returns to service — spot prices drop 12%",
  "IMF: Global supply chain disruption index at 2-year low",
  "Dubai Expo legacy programme: Belgian Pavilion attracts record 340K visitors",
];

/* ═══════════════════════════════════════════════════════════════
   § 11  END-GAME REPORT  (Sankey + DAG + full analytics)
═══════════════════════════════════════════════════════════════ */
function Sankey({ weekLog, budget }) {
  const W=660, H=340;
  const rev   = weekLog.reduce((s,w)=>s+w.revenue,0);
  const order = weekLog.reduce((s,w)=>s+w.orderCost,0);
  const hold  = weekLog.reduce((s,w)=>s+w.holdingCost,0);
  const stock = weekLog.reduce((s,w)=>s+w.stockoutCost,0);
  const crisis= weekLog.reduce((s,w)=>s+w.crisisCost,0);
  const finalC= (weekLog[weekLog.length-1]?.cashAfter)||budget;
  const maxV  = budget+rev;

  const LX=70, RX=W-90, NW=16, GAP=6;
  const scale=h=>(h/maxV)*(H-80);
  const lNodes=[
    {id:"budget",   label:`Start\n${fmt$(budget)}`,  v:budget, color:C.blue},
    {id:"revenue",  label:`Revenue\n${fmt$(rev)}`,   v:rev,    color:C.green},
  ];
  const rNodes=[
    {id:"order",   label:`Orders\n${fmt$(order)}`,   v:order,  color:C.orange},
    {id:"hold",    label:`Holding\n${fmt$(hold)}`,   v:hold,   color:C.amber},
    {id:"stock",   label:`Stockout\n${fmt$(stock)}`, v:stock,  color:C.red},
    {id:"crisis",  label:`Crisis\n${fmt$(crisis)}`,  v:crisis, color:C.purple},
    {id:"end",     label:`End Cash\n${fmt$(finalC)}`,v:Math.max(0,finalC), color:finalC>budget?C.teal:C.red},
  ];
  let lY=40; const lNd=lNodes.map(n=>{const h=Math.max(12,scale(n.v));const nd={...n,x:LX,y:lY,h};lY+=h+GAP;return nd;});
  let rY=40; const rNd=rNodes.map(n=>{const h=Math.max(12,scale(n.v));const nd={...n,x:RX-NW,y:rY,h};rY+=h+GAP;return nd;});
  const totalL=lNodes.reduce((s,n)=>s+n.v,0), totalR=rNodes.reduce((s,n)=>s+n.v,0);
  const flows=[];
  lNd.forEach(ln=>{
    let off=0;
    rNd.forEach(rn=>{
      const fv=ln.v*(rn.v/totalR);
      const fh=Math.max(1,scale(fv));
      const ry0=rn.y+rNd.slice(0,rNd.indexOf(rn)).reduce((s,x)=>{const flws=flows.filter(f=>f.rId===x.id);return s;},0)+flows.filter(f=>f.rId===rn.id).reduce((s,f)=>s+f.fh,0);
      flows.push({lId:ln.id,rId:rn.id,fh,lColor:ln.color,rColor:rn.color,ly0:ln.y+off,ly1:ln.y+off+fh,ry0,ry1:ry0+fh,val:fv});
      off+=fh;
    });
  });
  const mx=(LX+NW+RX-NW)/2;
  return(
    <div style={{background:C.panel,borderRadius:10,padding:"14px"}}>
      <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:10}}>CAPITAL FLOW SANKEY — ${(budget/1000).toFixed(0)}K STARTING BUDGET</div>
      <svg width={W} height={H} style={{display:"block",maxWidth:"100%"}}>
        <defs>{flows.map((f,i)=><linearGradient key={i} id={`sf${i}`} x1="0%" x2="100%"><stop offset="0%" stopColor={f.lColor} stopOpacity="0.5"/><stop offset="100%" stopColor={f.rColor} stopOpacity="0.5"/></linearGradient>)}</defs>
        {flows.map((f,i)=>{
          const d=`M${LX+NW} ${f.ly0} C${mx} ${f.ly0},${mx} ${f.ry0},${RX-NW} ${f.ry0} L${RX-NW} ${f.ry1} C${mx} ${f.ry1},${mx} ${f.ly1},${LX+NW} ${f.ly1} Z`;
          return<path key={i} d={d} fill={`url(#sf${i})`} opacity={0.65}/>;
        })}
        {lNd.map(n=>(
          <g key={n.id}>
            <rect x={n.x} y={n.y} width={NW} height={Math.max(n.h,4)} fill={n.color} rx={2}/>
            {n.label.split("\n").map((l,i)=><text key={i} x={n.x-5} y={n.y+Math.max(n.h,4)/2+(i-0.5)*11} textAnchor="end" fill={n.color} fontSize={9} fontFamily={F.mono} fontWeight={600}>{l}</text>)}
          </g>
        ))}
        {rNd.map(n=>(
          <g key={n.id}>
            <rect x={n.x} y={n.y} width={NW} height={Math.max(n.h,4)} fill={n.color} rx={2}/>
            {n.label.split("\n").map((l,i)=><text key={i} x={n.x+NW+5} y={n.y+Math.max(n.h,4)/2+(i-0.5)*11} fill={n.color} fontSize={9} fontFamily={F.mono} fontWeight={600}>{l}</text>)}
          </g>
        ))}
      </svg>
    </div>
  );
}

function DecisionDAG({ weekLog, decisions, budget }) {
  const W=680, H=280;
  const weeks=weekLog.length;
  const m={l:30,r:30,t:40,b:30};
  const iW=W-m.l-m.r, midY=H/2;
  const scX=i=>m.l+(i/Math.max(1,weeks-1))*iW;
  const zC=z=>z>Z_SAFE?C.green:z>Z_BANKRUPT?C.amber:C.red;

  const decisionMap={};
  decisions.forEach(d=>{decisionMap[d.week]=d;});

  return(
    <div style={{background:C.panel,borderRadius:10,padding:"14px"}}>
      <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginBottom:10}}>DECISION DAG — TIMELINE · GREEN=CHOSEN · RED=UNCHOSEN BRANCH</div>
      <svg width={W} height={H} style={{display:"block",maxWidth:"100%"}}>
        {/* Bankrupt zone */}
        <rect x={m.l} y={midY+25} width={iW} height={H-midY-25-m.b} fill={C.redFaint} opacity={0.35} rx={3}/>
        <text x={m.l+4} y={H-m.b-3} fill={C.red} fontSize={7} fontFamily={F.mono} opacity={0.6}>BANKRUPTCY ZONE (ζ &lt; {Z_BANKRUPT})</text>
        {/* Cash trajectory */}
        {weekLog.length>1&&(
          <polyline points={weekLog.map((r,i)=>`${scX(i)},${midY-cl(((r.cashAfter-0)/(budget*2)),0,1)*80}`).join(" ")} fill="none" stroke={C.teal} strokeWidth={1} opacity={0.3} strokeDasharray="2,2"/>
        )}
        {/* Spine */}
        <line x1={m.l} y1={midY} x2={m.l+iW} y2={midY} stroke={C.borderHi} strokeWidth={1.5} strokeDasharray="4,3"/>
        {/* Decision branches */}
        {decisions.map(d=>{
          const wRow=weekLog.find(r=>r.week===d.week);
          if(!wRow) return null;
          const sx=scX(d.week-1);
          const crisis=CRISES[d.crisisId];
          if(!crisis) return null;
          return crisis.options.filter(o=>o.id!==d.choiceId).map((opt,idx)=>{
            const angle=idx===0?-Math.PI/3.5:Math.PI/3.5;
            const bx=sx+55*Math.cos(angle), by=midY+55*Math.sin(angle);
            return(
              <g key={`${d.crisisId}-${opt.id}`}>
                <line x1={sx} y1={midY} x2={bx} y2={by} stroke={C.red} strokeWidth={1} strokeDasharray="3,3" opacity={0.5}/>
                <circle cx={bx} cy={by} r={5} fill={C.redFaint} stroke={C.red} strokeWidth={0.8} opacity={0.7}/>
                <text x={bx} y={by+(idx===0?-8:14)} textAnchor="middle" fill={C.red} fontSize={7} fontFamily={F.mono} opacity={0.7}>{opt.icon} {opt.label.substring(0,10)}</text>
              </g>
            );
          });
        })}
        {/* Spine nodes */}
        {weekLog.map((row,i)=>{
          const dec=decisionMap[row.week];
          const hasEv=!!dec;
          const ev=dec?CRISES[dec.crisisId]:null;
          const c=zC(row.z); const r=hasEv?11:8;
          return(
            <g key={i}>
              <circle cx={scX(i)} cy={midY} r={r} fill={hasEv?ev?.color||C.amber:c} opacity={0.9}/>
              {hasEv?<text x={scX(i)} y={midY+3} textAnchor="middle" dominantBaseline="middle" fontSize={9}>{ev?.icon}</text>
                    :<text x={scX(i)} y={midY+3} textAnchor="middle" dominantBaseline="middle" fill={C.bg} fontSize={7} fontFamily={F.mono} fontWeight={700}>{row.week}</text>}
              {(hasEv||i===0||i===weekLog.length-1||i%4===0)&&(
                <text x={scX(i)} y={midY-r-5} textAnchor="middle" fill={c} fontSize={8} fontFamily={F.mono}>{fmt$(row.cashAfter)}</text>
              )}
              {hasEv&&dec&&(
                <text x={scX(i)} y={midY-r-15} textAnchor="middle" fill={ev?.color||C.amber} fontSize={7} fontFamily={F.mono}>{dec.choice?.label?.substring(0,12)}</text>
              )}
            </g>
          );
        })}
        {/* X ticks */}
        {weekLog.filter((_,i)=>i%Math.ceil(weeks/10)===0).map((r,i)=>(
          <text key={i} x={scX(weekLog.indexOf(r))} y={midY+28} textAnchor="middle" fill={C.textDim} fontSize={7} fontFamily={F.mono}>W{r.week}</text>
        ))}
        {/* Legend */}
        <g transform={`translate(${m.l},12)`}>
          {[{c:C.green,l:"Safe Z"},{c:C.amber,l:"Grey Zone"},{c:C.red,l:"Distress"},{c:C.teal,l:"Cash trend"}].map(({c,l},i)=>(
            <g key={l} transform={`translate(${i*120},0)`}>
              <circle cx={6} cy={6} r={4} fill={c}/>
              <text x={14} y={10} fill={C.textDim} fontSize={7} fontFamily={F.mono}>{l}</text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

function EndGameReport({ gameLog, role, onClose, onRestart, onMenu }) {
  const { weekLog, decisions, budget, finalCash, finalZ } = gameLog;
  const [tab, setTab] = useState("overview");

  const totalRev    = weekLog.reduce((s,w)=>s+w.revenue,0);
  const totalOrder  = weekLog.reduce((s,w)=>s+w.orderCost,0);
  const totalHold   = weekLog.reduce((s,w)=>s+w.holdingCost,0);
  const totalStock  = weekLog.reduce((s,w)=>s+w.stockoutCost,0);
  const totalCrisis = weekLog.reduce((s,w)=>s+w.crisisCost,0);
  const totalCost   = totalOrder+totalHold+totalStock+totalCrisis;
  const netProfit   = totalRev-totalCost;
  const roi         = budget>0?((finalCash-budget)/budget*100):0;
  const weeks       = weekLog.length;

  // Z-trajectory from weekLog
  const zData   = weekLog.map(w=>w.z);
  const cashData = weekLog.map(w=>w.cashAfter);

  const st=zSt(finalZ);
  const rapiRaw=finalCash>0?(finalCash/budget)*Math.log(Math.max(0.01,finalZ)):0;
  const grade=rapiRaw>0.6?"A+":rapiRaw>0.35?"A":rapiRaw>0.15?"B":roi>-20?"C":"D";
  const gCol={"A+":C.teal,A:C.green,B:C.amber,C:C.orange,D:C.red}[grade];

  // Per-event counterfactual
  const counterfactual=decisions.map(d=>{
    const crisis=CRISES[d.crisisId]; if(!crisis) return null;
    const chosen=crisis.options.find(o=>o.id===d.choiceId);
    const bestOpt=crisis.options.reduce((b,o)=>o.zDelta>b.zDelta?o:b);
    const worstOpt=crisis.options.reduce((w,o)=>o.zDelta<w.zDelta?o:w);
    return{...d,crisis,chosen,bestOpt,worstOpt,wasOptimal:chosen?.id===bestOpt?.id};
  }).filter(Boolean);

  const Sparkline=({data,color,w=280,h=40})=>{
    const min=Math.min(...data),max=Math.max(...data),range=max-min||1;
    const pts=data.map((v,i)=>`${(i/(data.length-1))*w},${h-((v-min)/range)*h}`).join(" ");
    return<svg width={w} height={h} style={{display:"block"}}><polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round"/></svg>;
  };

  const TABS=[["overview","📊 Overview"],["weekly","📅 Weekly P&L"],["sankey","🌊 Capital Flow"],["dag","🔀 Decision DAG"],["events","⚡ Event Audit"]];

  return(
    <div style={{position:"fixed",inset:0,zIndex:700,background:"rgba(2,4,8,0.96)",backdropFilter:"blur(7px)",display:"flex",alignItems:"center",justifyContent:"center",padding:14,overflowY:"auto"}}>
      <style>{`@keyframes pulseGlow{0%,100%{box-shadow:none}50%{box-shadow:0 0 20px ${gCol}55}}`}</style>
      <div style={{background:C.bg,border:`1px solid ${C.borderHi}`,borderRadius:16,width:"100%",maxWidth:920,maxHeight:"94vh",display:"flex",flexDirection:"column",overflow:"hidden"}}>

        {/* Header */}
        <div style={{padding:"16px 22px",borderBottom:`1px solid ${C.border}`,flexShrink:0,background:`linear-gradient(135deg,${C.panel} 0%,${C.bg} 100%)`}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
            <div>
              <div style={{fontFamily:F.display,fontSize:26,fontWeight:700,color:C.textBright,letterSpacing:3}}>POST-SIMULATION INTELLIGENCE REPORT</div>
              <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:2,marginTop:2}}>{role.name.toUpperCase()} · {weeks} WEEKS COMPLETED · BUDGET ${(budget/1000).toFixed(0)}K</div>
            </div>
            <div style={{textAlign:"center",animation:"pulseGlow 2s infinite"}}>
              <div style={{fontFamily:F.display,fontSize:52,color:gCol,lineHeight:1}}>{grade}</div>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1}}>FINAL GRADE</div>
            </div>
          </div>
          {/* KPI strip */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:9}}>
            {[
              {l:"Final Cash",    v:fmt$(finalCash), s:`${roi>=0?"+":""}${roi.toFixed(1)}% ROI`, c:finalCash>budget?C.green:C.red},
              {l:"Z-Score",       v:finalZ.toFixed(2),s:st.l,                                    c:st.c},
              {l:"Total Revenue", v:fmt$(totalRev),  s:`${weeks}wk`,                              c:C.teal},
              {l:"Crisis Costs",  v:fmt$(totalCrisis),s:`${decisions.length} events`,             c:C.purple},
              {l:"Fill Rate",     v:weekLog.length>0?(weekLog.reduce((s,w)=>s+(w.soldK||0)+(w.soldB||0),0)/Math.max(1,weekLog.reduce((s,w)=>s+(w.dK||100)+(w.dB||1000),0))*100).toFixed(0)+"%":"—", s:"demand met", c:C.amber},
            ].map(x=>(
              <div key={x.l} style={{background:C.panel,borderRadius:7,padding:"9px 11px"}}>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:3}}>{x.l}</div>
                <div style={{fontFamily:F.display,fontSize:20,color:x.c,fontWeight:700}}>{x.v}</div>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginTop:1}}>{x.s}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,flexShrink:0,background:C.surface,overflowX:"auto"}}>
          {TABS.map(([id,lbl])=>(
            <button key={id} onClick={()=>setTab(id)}
              style={{padding:"9px 15px",background:"none",border:"none",borderBottom:`2px solid ${tab===id?C.blue:"transparent"}`,color:tab===id?C.blue:C.textDim,fontFamily:F.mono,fontSize:10,cursor:"pointer",whiteSpace:"nowrap",transition:"all 0.12s"}}>
              {lbl}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{flex:1,overflowY:"auto",padding:"16px 20px"}}>

          {/* OVERVIEW */}
          {tab==="overview"&&(
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <div style={{background:C.panel,borderRadius:9,padding:"12px 14px"}}>
                  <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:7}}>CASH TRAJECTORY</div>
                  <Sparkline data={cashData} color={finalCash>budget?C.teal:C.red} w={280} h={50}/>
                  <div style={{display:"flex",justifyContent:"space-between",marginTop:5}}>
                    <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>W1: {fmt$(budget)}</span>
                    <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>W{weeks}: {fmt$(finalCash)}</span>
                  </div>
                </div>
                <div style={{background:C.panel,borderRadius:9,padding:"12px 14px"}}>
                  <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:7}}>Z-SCORE TRAJECTORY</div>
                  <Sparkline data={zData} color={finalZ>Z_SAFE?C.green:finalZ>Z_BANKRUPT?C.amber:C.red} w={280} h={50}/>
                  <div style={{display:"flex",justifyContent:"space-between",marginTop:5}}>
                    <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>Start: 2.40</span>
                    <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>End: {finalZ.toFixed(2)} ({st.l})</span>
                  </div>
                </div>
              </div>
              {/* Cost breakdown */}
              <div style={{background:C.panel,borderRadius:9,padding:"12px 14px"}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:10}}>COST BREAKDOWN vs REVENUE</div>
                {[
                  {l:"Revenue",       v:totalRev,    c:C.green,  pos:true},
                  {l:"Order Costs",   v:totalOrder,  c:C.orange},
                  {l:"Holding Costs", v:totalHold,   c:C.amber},
                  {l:"Stockout Pen.", v:totalStock,  c:C.red},
                  {l:"Crisis Costs",  v:totalCrisis, c:C.purple},
                  {l:"Net Profit",    v:netProfit,   c:netProfit>=0?C.teal:C.red, bold:true},
                ].map(x=>(
                  <div key={x.l} style={{display:"flex",alignItems:"center",gap:10,marginBottom:5}}>
                    <div style={{width:100,fontSize:9,fontFamily:F.mono,color:C.textDim,flexShrink:0}}>{x.l}</div>
                    <div style={{flex:1,height:14,background:C.panel2,borderRadius:2,overflow:"hidden"}}>
                      <div style={{height:"100%",width:`${cl(Math.abs(x.v)/Math.max(totalRev,1)*100,0,100)}%`,background:x.c,opacity:0.8}}/>
                    </div>
                    <div style={{width:70,textAlign:"right",fontFamily:F.mono,fontSize:11,color:x.c,fontWeight:x.bold?700:400}}>{fmt$(x.v)}</div>
                  </div>
                ))}
              </div>
              {/* CFO assessment */}
              <div style={{background:`${gCol}0C`,border:`1px solid ${gCol}33`,borderRadius:9,padding:"12px 14px"}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:gCol,letterSpacing:1.5,marginBottom:7}}>▸ CFO ASSESSMENT</div>
                <div style={{fontFamily:F.ui,fontSize:12,color:C.text,lineHeight:1.8}}>
                  {grade==="A+"&&`Outstanding. ${roi.toFixed(1)}% ROI on $${(budget/1000).toFixed(0)}k while maintaining Z=${finalZ.toFixed(2)}. Crisis response decisiveness was exemplary.`}
                  {grade==="A" &&`Strong performance. ${roi.toFixed(1)}% ROI with sound Z-Score management. ${counterfactual.filter(c=>!c.wasOptimal).length} suboptimal crisis decisions — review the Event Audit tab.`}
                  {grade==="B" &&`Adequate but value left on table. Crisis costs of ${fmt$(totalCrisis)} compressed margins. Z-Score drift to ${finalZ.toFixed(2)} signals reactive risk management.`}
                  {grade==="C" &&`Capital erosion detected. Stockout penalties (${fmt$(totalStock)}) and crisis costs (${fmt$(totalCrisis)}) combined signal poor strategy-event alignment.`}
                  {grade==="D" &&`Critical underperformance. ${finalCash<0?"Cash went negative — bankruptcy triggered. ":""}Z=${finalZ.toFixed(2)} reflects structural instability. Full operational review required.`}
                </div>
              </div>
              {/* EOQ recommendations */}
              <div style={{background:C.panel,borderRadius:9,padding:"12px 14px"}}>
                <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:9}}>ANALYTICAL RECOMMENDATIONS (from brewerySupplyChain.js)</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                  {[{prod:"kegs",label:"Kegs",color:C.amber},{prod:"bottles",label:"Bottles",color:C.blue}].map(x=>(
                    <div key={x.prod} style={{background:C.panel2,borderRadius:7,padding:"10px 12px"}}>
                      <div style={{fontFamily:F.mono,fontSize:11,fontWeight:700,color:x.color,marginBottom:7}}>{x.label}</div>
                      {[{l:"EOQ",v:RECS[x.prod].eoq},{l:"Safety Stock (95%)",v:RECS[x.prod].ss},{l:"Reorder Point",v:RECS[x.prod].rop},{l:"Demand μ",v:PRODUCTS[x.prod].demandMu+"/wk"},{l:"Sale Price",v:`$${PRODUCTS[x.prod].salePrice}`}].map(r=>(
                        <div key={r.l} style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                          <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>{r.l}</span>
                          <span style={{fontSize:10,fontFamily:F.mono,color:x.color,fontWeight:700}}>{r.v}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* WEEKLY P&L */}
          {tab==="weekly"&&(
            <div style={{background:C.panel,borderRadius:9,overflow:"hidden"}}>
              <table style={{width:"100%",borderCollapse:"collapse",fontFamily:F.mono,fontSize:9}}>
                <thead><tr style={{background:C.panel2}}>
                  {["Wk","Cash","Δ","Z","Revenue","Orders","Holding","Stockout","Crisis","Event"].map(h=>(
                    <th key={h} style={{padding:"7px 9px",textAlign:h==="Wk"||h==="Event"?"left":"right",color:C.textDim,fontSize:8,letterSpacing:1,borderBottom:`1px solid ${C.border}`}}>{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {weekLog.map((row,i)=>{
                    const prev=i===0?budget:weekLog[i-1].cashAfter;
                    const delta=row.cashAfter-prev;
                    const ev=row.event;
                    const zc=zSt(row.z);
                    return(
                      <tr key={row.week} style={{borderTop:`1px solid ${C.border}`,background:ev?`${ev.color||C.amber}07`:"transparent"}}>
                        <td style={{padding:"6px 9px",color:C.textDim}}>{row.week}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:row.cashAfter<0?C.red:row.cashAfter<budget*0.3?C.amber:C.text}}>{fmt$(row.cashAfter)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:delta>=0?C.green:C.red,fontWeight:600}}>{delta>=0?"+":""}{fmt$(delta)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:zc.c}}>{row.z.toFixed(2)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:C.green}}>{fmt$(row.revenue)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:C.textDim}}>{fmt$(row.orderCost)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:C.textDim}}>{fmt$(row.holdingCost)}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:row.stockoutCost>0?C.red:C.textDim}}>{row.stockoutCost>0?fmt$(row.stockoutCost):"—"}</td>
                        <td style={{padding:"6px 9px",textAlign:"right",color:row.crisisCost>0?C.purple:C.textDim,fontWeight:row.crisisCost>0?700:400}}>{row.crisisCost>0?fmt$(row.crisisCost):"—"}</td>
                        <td style={{padding:"6px 9px"}}>{ev?<span style={{color:ev.color||C.amber,fontSize:9}}>{ev.eventIcon} {ev.choiceLabel}</span>:<span style={{color:C.textDim}}>—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot><tr style={{background:C.panel2,borderTop:`2px solid ${C.border}`}}>
                  <td style={{padding:"7px 9px",color:C.textBright,fontWeight:700}}>TOTAL</td>
                  <td style={{padding:"7px 9px",textAlign:"right",color:finalCash>budget?C.green:C.red,fontWeight:700}}>{fmt$(finalCash)}</td>
                  <td style={{padding:"7px 9px",textAlign:"right",color:finalCash>budget?C.green:C.red,fontWeight:700}}>{finalCash>budget?"+":""}{fmt$(finalCash-budget)}</td>
                  <td style={{padding:"7px 9px",textAlign:"right",color:zSt(finalZ).c}}>{finalZ.toFixed(2)}</td>
                  <td style={{padding:"7px 9px",textAlign:"right",color:C.green,fontWeight:700}}>{fmt$(totalRev)}</td>
                  <td style={{padding:"7px 9px",textAlign:"right",fontWeight:700}}>{fmt$(totalOrder)}</td>
                  <td style={{padding:"7px 9px",textAlign:"right",fontWeight:700}}>{fmt$(totalHold)}</td>
                  <td style={{padding:"7px 9px",textAlign:"right",color:C.red,fontWeight:700}}>{fmt$(totalStock)}</td>
                  <td style={{padding:"7px 9px",textAlign:"right",color:C.purple,fontWeight:700}}>{fmt$(totalCrisis)}</td>
                  <td/>
                </tr></tfoot>
              </table>
            </div>
          )}

          {tab==="sankey"&&weekLog.length>0&&<Sankey weekLog={weekLog} budget={budget}/>}
          {tab==="dag"&&weekLog.length>0&&<DecisionDAG weekLog={weekLog} decisions={decisions} budget={budget}/>}

          {/* EVENT AUDIT */}
          {tab==="events"&&(
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {counterfactual.length===0&&<div style={{textAlign:"center",padding:"32px",fontFamily:F.mono,color:C.textDim}}>No crisis decisions recorded in this session.</div>}
              {counterfactual.map((cf,i)=>(
                <div key={i} style={{background:C.panel,border:`1px solid ${cf.crisis.color||C.amber}44`,borderRadius:11,overflow:"hidden"}}>
                  <div style={{background:`linear-gradient(135deg,${cf.crisis.color||C.amber}18,transparent)`,borderBottom:`1px solid ${cf.crisis.color||C.amber}33`,padding:"10px 14px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <div style={{display:"flex",gap:9,alignItems:"center"}}>
                      <span style={{fontSize:19}}>{cf.crisis.icon}</span>
                      <div>
                        <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:C.textBright}}>{cf.crisis.title}</div>
                        <div style={{fontSize:8,fontFamily:F.mono,color:cf.crisis.color||C.amber,letterSpacing:1}}>WEEK {cf.week} · {cf.crisis.type?.toUpperCase()}</div>
                      </div>
                    </div>
                    <div style={{fontSize:9,fontFamily:F.mono,padding:"3px 9px",borderRadius:4,background:cf.wasOptimal?C.greenFaint:C.amberFaint,color:cf.wasOptimal?C.green:C.amber}}>
                      {cf.wasOptimal?"✓ OPTIMAL CHOICE":"⚠ SUBOPTIMAL CHOICE"}
                    </div>
                  </div>
                  <div style={{padding:"11px 14px"}}>
                    <div style={{display:"grid",gridTemplateColumns:`repeat(${cf.crisis.options.length},1fr)`,gap:8}}>
                      {cf.crisis.options.map(opt=>{
                        const isChosen=opt.id===cf.choiceId;
                        const isBest=opt.id===cf.bestOpt?.id;
                        return(
                          <div key={opt.id} style={{background:isChosen?`${cf.crisis.color||C.amber}12`:C.panel2,border:`1.5px solid ${isChosen?cf.crisis.color||C.amber:C.border}`,borderRadius:8,padding:"9px 11px"}}>
                            {isChosen&&<div style={{fontSize:7,fontFamily:F.mono,color:cf.crisis.color||C.amber,marginBottom:4,letterSpacing:1}}>✓ YOUR CHOICE</div>}
                            {isBest&&!isChosen&&<div style={{fontSize:7,fontFamily:F.mono,color:C.green,marginBottom:4,letterSpacing:1}}>★ OPTIMAL</div>}
                            <div style={{fontSize:17,marginBottom:4}}>{opt.icon}</div>
                            <div style={{fontFamily:F.mono,fontSize:10,fontWeight:700,color:isChosen?cf.crisis.color||C.amber:C.text,marginBottom:5}}>{opt.label}</div>
                            {[
                              {l:"Cost",     v:opt.cost===0?"Free":opt.cost<0?`+${fmt$(Math.abs(opt.cost))}`:fmt$(opt.cost),  c:opt.cost>0?C.red:opt.cost<0?C.green:C.textDim},
                              {l:"Z Delta",  v:`${opt.zDelta>=0?"+":""}${opt.zDelta.toFixed(2)}`,c:opt.zDelta>=0?C.green:C.red},
                              {l:"Disruption",v:(opt.shockWeeks||[]).length===0?"None":`${(opt.shockWeeks||[]).length}wk`,c:(opt.shockWeeks||[]).length>0?C.orange:C.textDim},
                            ].map(x=>(
                              <div key={x.l} style={{display:"flex",justifyContent:"space-between",marginBottom:2}}>
                                <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.l}</span>
                                <span style={{fontSize:9,fontFamily:F.mono,color:x.c,fontWeight:600}}>{x.v}</span>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                    <div style={{marginTop:9,background:C.panel2,borderRadius:6,padding:"8px 11px",fontSize:10,fontFamily:F.ui,color:C.text,lineHeight:1.65}}>
                      <strong style={{color:cf.wasOptimal?C.green:C.amber}}>Outcome:</strong> {cf.chosen?.outcome}
                      {!cf.wasOptimal&&cf.bestOpt&&<span style={{color:C.textDim}}> — Best option was <strong style={{color:C.green}}>{cf.bestOpt.label}</strong> (ζ +{cf.bestOpt.zDelta.toFixed(2)} vs chosen ζ {cf.chosen?.zDelta>=0?"+":""}{cf.chosen?.zDelta?.toFixed(2)}).</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{borderTop:`1px solid ${C.border}`,padding:"12px 20px",flexShrink:0,display:"flex",gap:9,background:C.surface}}>
          <button onClick={onRestart} style={{flex:1,background:C.blueD,color:"#fff",border:"none",padding:"9px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer",fontWeight:700}}>↺ Restart</button>
          <button onClick={onMenu}    style={{flex:1,background:C.panel2,color:C.text,border:`1px solid ${C.borderHi}`,padding:"9px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>⊞ Role Select</button>
          <button onClick={onClose}   style={{flex:1,background:"none",color:C.textDim,border:`1px solid ${C.border}`,padding:"9px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>✕ Close</button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   § 12  MAIN GAME
═══════════════════════════════════════════════════════════════ */
function Game({ role, onMenu }) {
  const [week,          setWeek]         = useState(1);
  const [running,       setRunning]      = useState(false);
  const [paused,        setPaused]       = useState(false);
  const [cash,          setCash]         = useState(role.budget);
  const [z,             setZ]            = useState(2.4);
  const [gameOver,      setGameOver]     = useState(false);
  const [showReport,    setShowReport]   = useState(false);
  const [showSim,       setShowSim]      = useState(false);
  const [resolved,      setResolved]     = useState({});
  const [randomEvents,  setRandomEvents] = useState([]);
  const [dismissed,     setDismissed]    = useState(new Set());
  const [exportRoutes,  setExportRoutes] = useState([]);
  const [disrupted,     setDisrupted]    = useState([]);
  const [strategy,      setStrategy]     = useState("balanced");
  const [weekLog,       setWeekLog]      = useState([]);
  const [decisions,     setDecisions]    = useState([]);
  const [shockWeekList, setShockWeekList]= useState([]);
  const [bankruptAlert, setBankruptAlert]= useState(false);
  const [alertDismissed,setAlertDismissed]=useState(false);
  const [popupCity,     setPopupCity]    = useState(null);
  const newsItems = useMemo(()=>[...NEWS_POOL].sort(()=>Math.random()-0.5).slice(0,10),[]);
  const cashRef = useRef(role.budget);

  useEffect(()=>{ cashRef.current = cash; },[cash]);

  // Game tick — uses exact PRODUCTS/HOPS math
  const invRef = useRef({
    kegs:150, bottles:500, hops: (PRODUCTS.kegs.demandMu*HOPS.kgPerKeg + PRODUCTS.bottles.demandMu*HOPS.kgPerBottle)*4,
    pipK:[], pipB:[], pipH:[],
  });

  const schedule   = role.crisisSchedule||[];
  const activeCrisisEntry = schedule.find(c=>c.w===week&&!resolved[c.id]);
  const activeCrisis = activeCrisisEntry ? CRISES[activeCrisisEntry.id] : null;

  useEffect(()=>{
    if(activeCrisis&&!resolved[activeCrisis.id]){ setRunning(false); setPaused(true); }
  },[week,activeCrisis?.id]);

  // Random events (proportional to role.eventRate)
  useEffect(()=>{
    if(!running||paused) return;
    if(Math.random()<(role.eventRate||0.2)/10){
      const avail=RANDOM_EVENTS.filter(e=>!dismissed.has(e.id));
      const pick=avail[Math.floor(Math.random()*avail.length)];
      if(!pick) return;
      let queued = false;
      setRandomEvents(prev=>{
        if(prev.length>=(role.maxSimulEvents||2)) return prev;
        queued = true;
        return [...prev.filter(e=>e.id!==pick.id),pick];
      });
      if(queued){ setRunning(false); setPaused(true); }
    }
  },[week,running,paused,dismissed,role.eventRate,role.maxSimulEvents]);

  // Main simulation tick using brewerySupplyChain.js math
  const tickRef = useRef(null);
  useEffect(()=>{
    if(!running||paused||gameOver){clearInterval(tickRef.current);return;}
    tickRef.current=setInterval(()=>{
      setWeek(w=>{
        if(w>=role.weeks){setRunning(false);return w;}
        const nextW=w+1;
        const inv=invRef.current;
        const ropK=computeROP("kegs",role.serviceLevel||0.95);
        const ropB=computeROP("bottles",role.serviceLevel||0.95);
        const hopsDPW=PRODUCTS.kegs.demandMu*HOPS.kgPerKeg+PRODUCTS.bottles.demandMu*HOPS.kgPerBottle;
        // Receive deliveries
        const arrivingK=inv.pipK.filter(p=>p.at===nextW);
        const arrivingB=inv.pipB.filter(p=>p.at===nextW);
        const arrivingH=inv.pipH.filter(p=>p.at===nextW);
        for(const p of arrivingK) inv.kegs+=p.qty;
        for(const p of arrivingB) inv.bottles+=p.qty;
        for(const p of arrivingH) inv.hops+=p.qty;
        inv.pipK=inv.pipK.filter(p=>p.at>nextW);
        inv.pipB=inv.pipB.filter(p=>p.at>nextW);
        inv.pipH=inv.pipH.filter(p=>p.at>nextW);
        // Sample demand (Box-Muller)
        const disruptedNow=disrupted.length>0;
        const dK=Math.round(sampleNormal(PRODUCTS.kegs.demandMu,   disruptedNow?PRODUCTS.kegs.demandSigma*0.4:PRODUCTS.kegs.demandSigma));
        const dB=Math.round(sampleNormal(PRODUCTS.bottles.demandMu,disruptedNow?PRODUCTS.bottles.demandSigma*0.4:PRODUCTS.bottles.demandSigma));
        // Hops gate
        const hopsNeeded=dK*HOPS.kgPerKeg+dB*HOPS.kgPerBottle;
        const hopsFrac=hopsNeeded>0?Math.min(1,inv.hops/hopsNeeded):1;
        inv.hops-=Math.min(inv.hops,hopsNeeded*hopsFrac);
        const prodK=Math.floor(dK*hopsFrac), prodB=Math.floor(dB*hopsFrac);
        const soldK=Math.min(inv.kegs,prodK), soldB=Math.min(inv.bottles,prodB);
        const shortK=dK-soldK, shortB=dB-soldB;
        inv.kegs-=soldK; inv.bottles-=soldB;
        // Costs and revenue
        const wRev    = soldK*PRODUCTS.kegs.salePrice + soldB*PRODUCTS.bottles.salePrice;
        const wStock  = shortK*PRODUCTS.kegs.stockoutPenalty + shortB*PRODUCTS.bottles.stockoutPenalty;
        const wHold   = inv.kegs*PRODUCTS.kegs.holdingCost + inv.bottles*PRODUCTS.bottles.holdingCost;
        // Reorder logic
        const strat=STRATEGY_ORDERS[strategy]||STRATEGY_ORDERS.balanced;
        const pendK=inv.pipK.filter(p=>p.at>nextW).reduce((s,p)=>s+p.qty,0);
        const pendB=inv.pipB.filter(p=>p.at>nextW).reduce((s,p)=>s+p.qty,0);
        let wOrder=0, spendableCash=cashRef.current;
        if(!disruptedNow && inv.kegs+pendK<ropK){
          const c=strat.kegs*PRODUCTS.kegs.orderCost;
          if(spendableCash>=c){ wOrder+=c; spendableCash-=c; inv.pipK.push({qty:strat.kegs,at:nextW+PRODUCTS.kegs.leadTime}); }
        }
        if(inv.bottles+pendB<ropB){
          const c=strat.bottles*PRODUCTS.bottles.orderCost;
          if(spendableCash>=c){ wOrder+=c; spendableCash-=c; inv.pipB.push({qty:strat.bottles,at:nextW+PRODUCTS.bottles.leadTime}); }
        }
        if(inv.hops<hopsDPW*2){
          const hQ=hopsDPW*8; const hC=hQ*HOPS.costPerKg;
          if(spendableCash>=hC){ wOrder+=hC; spendableCash-=hC; inv.pipH.push({qty:hQ,at:nextW+HOPS.leadTime}); }
        }

        setCash(prev=>{
          const next=prev+wRev-wHold-wStock-wOrder;
          cashRef.current = next;
          // Z-score update
          setZ(pz=>{
            const nz=cl(next<BUDGET?cl(pz+(Math.random()-0.52)*0.11,0.5,4.0):pz,0.5,4.0);
            if((nz<Z_BANKRUPT||next<-10000)&&!gameOver){ setRunning(false); setGameOver(true); }
            // Bankruptcy warning
            if(!alertDismissed&&(next<0||nz<Z_BANKRUPT||next<BUDGET*0.15||nz<1.5)) setBankruptAlert(true);
            // Append week log
            setWeekLog(wl=>[...wl,{
              week:nextW, cashAfter:Math.round(next), z:Math.round(nz*100)/100,
              revenue:Math.round(wRev), orderCost:Math.round(wOrder),
              holdingCost:Math.round(wHold), stockoutCost:Math.round(wStock), crisisCost:0,
              soldK, soldB, dK, dB, shortK, shortB,
            }]);
            return nz;
          });
          return next;
        });
        // Decay disruption randomly
        setDisrupted(p=>p.filter(()=>Math.random()>0.25));
        return nextW;
      });
    },2800);
    return()=>clearInterval(tickRef.current);
  },[running,paused,gameOver,disrupted,strategy,alertDismissed]);

  useEffect(()=>{if(week>=role.weeks&&!running&&!gameOver)setGameOver(true);},[week,running,gameOver,role.weeks]);

  const handleCrisisDecision=useCallback((opt)=>{
    const cost=opt.cost>0?opt.cost:0;
    const gain=opt.cost<0?Math.abs(opt.cost):0;
    setCash(b=>b-cost+gain);
    setZ(pz=>cl(pz+opt.zDelta,0.5,4.0));
    setResolved(r=>({...r,[activeCrisis.id]:true}));
    if((opt.shockWeeks||[]).length>0) setShockWeekList(p=>[...p,...(opt.shockWeeks||[]).map(s=>week+s)]);
    if((opt.shockWeeks||[]).length>0) setDisrupted(p=>[...new Set([...p,activeCrisis.affectedCity||""])]);
    setDecisions(d=>[...d,{crisisId:activeCrisis.id,week,choiceId:opt.id,choice:opt}]);
    setWeekLog(wl=>{
      if(!wl.length) return wl;
      const last={...wl[wl.length-1]};
      last.crisisCost=(last.crisisCost||0)+cost;
      last.cashAfter=Math.round(last.cashAfter-cost+gain);
      last.event={crisisId:activeCrisis.id,choiceId:opt.id,choiceLabel:opt.label,eventIcon:activeCrisis.icon,color:activeCrisis.color};
      return [...wl.slice(0,-1),last];
    });
    setPaused(false); setRunning(true);
  },[activeCrisis,week]);

  const handleRandomAccept=useCallback((ev)=>{
    setCash(b=>b-(ev.effect.cost||0)+(ev.effect.revenue||0));
    setZ(pz=>cl(pz+(ev.effect.zDelta||0),0.5,4.0));
    if(ev.effect.routeUnlock) setExportRoutes(p=>[...new Set([...p,ev.effect.routeUnlock])]);
    if(ev.effect.routeBlock)  setDisrupted(p=>[...new Set([...p,ev.effect.routeBlock])]);
    setRandomEvents(p=>p.filter(e=>e.id!==ev.id));
    setDismissed(p=>new Set([...p,ev.id]));
    if(randomEvents.filter(e=>e.id!==ev.id).length===0){setPaused(false);setRunning(true);}
  },[randomEvents]);

  const handleRandomDecline=useCallback((ev)=>{
    if(ev.effect.zDelta<0) setZ(pz=>cl(pz+(ev.effect.zDelta||0),0.5,4.0));
    if(ev.effect.routeBlock) setDisrupted(p=>[...new Set([...p,ev.effect.routeBlock])]);
    setRandomEvents(p=>p.filter(e=>e.id!==ev.id));
    setDismissed(p=>new Set([...p,ev.id]));
    if(randomEvents.filter(e=>e.id!==ev.id).length===0){setPaused(false);setRunning(true);}
  },[randomEvents]);

  const handleRestart=()=>{
    setWeek(1);setRunning(false);setPaused(false);setCash(role.budget);setZ(2.4);
    setGameOver(false);setShowReport(false);setResolved({});setDecisions([]);
    cashRef.current=role.budget;
    setRandomEvents([]);setDismissed(new Set());setExportRoutes([]);
    setDisrupted([]);setStrategy("balanced");setWeekLog([]);setShockWeekList([]);
    setBankruptAlert(false);setAlertDismissed(false);setPopupCity(null);
    invRef.current={kegs:150,bottles:500,
      hops:(PRODUCTS.kegs.demandMu*HOPS.kgPerKeg+PRODUCTS.bottles.demandMu*HOPS.kgPerBottle)*4,
      pipK:[],pipB:[],pipH:[]};
  };

  const st=zSt(z); const pct=cash/role.budget;
  const completedCrises=schedule.filter(c=>resolved[c.id]).length;
  const nextCrisis=schedule.find(c=>c.w>week&&!resolved[c.id]);
  const rapiRaw=cash>0?(cash/role.budget)*Math.log(Math.max(0.01,z)):0;
  const grade=rapiRaw>0.6?"A":rapiRaw>0.35?"B":rapiRaw>0.15?"C":"D";
  const gradeColor={A:C.teal,B:C.amber,C:C.orange,D:C.red}[grade];

  const gameLog=useMemo(()=>({
    weekLog, decisions, budget:role.budget, finalCash:cash, finalZ:z,
    exportRoutes, shockWeeks:shockWeekList,
  }),[weekLog,decisions,cash,z,exportRoutes,shockWeekList]);

  const gameState=useMemo(()=>({
    cash, z, week, role, shockWeeks:shockWeekList, gameLog,
    currentStrategy:strategy, exportRoutes,
  }),[cash,z,week,role,shockWeekList,gameLog,strategy,exportRoutes]);

  const activeCrisisCity=activeCrisis?.affectedCity;

  return(
    <div style={{background:C.bg,minHeight:"100vh",color:C.text,fontFamily:F.ui}}>
      <style>{`*{box-sizing:border-box;}body{margin:0;}
        @keyframes blink{0%,100%{opacity:1}50%{opacity:0.3}}
        @keyframes crisisIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
        @keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}
        @keyframes pulseG{0%,100%{text-shadow:none}50%{text-shadow:0 0 18px currentColor}}
        input[type=range]{cursor:pointer;}
        ::-webkit-scrollbar{width:5px;height:5px;}
        ::-webkit-scrollbar-track{background:${C.panel};}
        ::-webkit-scrollbar-thumb{background:${C.borderHi};border-radius:3px;}`}
      </style>

      {showReport&&<EndGameReport gameLog={gameLog} role={role} onClose={()=>setShowReport(false)} onRestart={handleRestart} onMenu={onMenu}/>}
      {showSim&&<StrategySimPopup gameState={gameState} onClose={()=>setShowSim(false)}/>}
      <BankruptcyAlert cash={cash} z={z} budget={role.budget} onDismiss={()=>{setBankruptAlert(false);setAlertDismissed(true);}}/>

      {/* Game-over overlay */}
      {gameOver&&!showReport&&(
        <div style={{position:"fixed",inset:0,zIndex:650,background:"rgba(2,4,8,0.93)",backdropFilter:"blur(6px)",display:"flex",alignItems:"center",justifyContent:"center"}}>
          <div style={{background:C.panel,border:`2px solid ${z>=Z_BANKRUPT&&cash>0?C.green:C.red}`,borderRadius:16,padding:"32px 40px",maxWidth:480,width:"92%",textAlign:"center",animation:"fadeIn 0.4s ease"}}>
            <div style={{fontSize:48,marginBottom:10}}>{z>=Z_BANKRUPT&&cash>0?"🏆":"💸"}</div>
            <h2 style={{fontFamily:F.display,fontSize:22,color:z>=Z_BANKRUPT&&cash>0?C.green:C.red,margin:"0 0 6px",letterSpacing:2}}>{z>=Z_BANKRUPT&&cash>0?"SIMULATION COMPLETE":"BREWERY BANKRUPT"}</h2>
            {(z<Z_BANKRUPT||cash<0)&&(
              <div style={{background:C.redFaint,border:`1px solid ${C.red}44`,borderRadius:7,padding:"8px 12px",marginBottom:12,fontFamily:F.mono,fontSize:10,color:C.red}}>
                {cash<0?`Cash negative: ${fmt$(cash)}`:""} {z<Z_BANKRUPT?`Z-Score: ${z.toFixed(2)} below ${Z_BANKRUPT} threshold`:""}
              </div>
            )}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:9,marginBottom:18}}>
              {[{l:"Grade",v:grade,c:gradeColor},{l:"Final ζ",v:z.toFixed(2),c:st.c},{l:"Cash",v:fmt$(cash),c:cash>role.budget*0.5?C.green:C.amber}].map(x=>(
                <div key={x.l} style={{background:C.panel2,borderRadius:7,padding:"10px 7px"}}>
                  <div style={{fontFamily:F.display,fontSize:22,color:x.c,fontWeight:700,animation:"pulseG 2s infinite"}}>{x.v}</div>
                  <div style={{fontFamily:F.mono,fontSize:8,color:C.textDim,marginTop:2}}>{x.l}</div>
                </div>
              ))}
            </div>
            <div style={{display:"flex",gap:8,justifyContent:"center",flexWrap:"wrap"}}>
              <button onClick={()=>setShowReport(true)} style={{background:`linear-gradient(135deg,${C.teal},${C.blue})`,color:"#fff",border:"none",padding:"9px 20px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer",fontWeight:700}}>📊 Full Report</button>
              <button onClick={handleRestart} style={{background:C.panel2,color:C.text,border:`1px solid ${C.borderHi}`,padding:"9px 16px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>↺ Restart</button>
              <button onClick={onMenu} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"9px 13px",borderRadius:7,fontFamily:F.mono,fontSize:11,cursor:"pointer"}}>← Roles</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{background:C.surface,borderBottom:`1px solid ${C.border}`,padding:"7px 16px",display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}>
        <div style={{display:"flex",alignItems:"center",gap:9}}>
          <button onClick={onMenu} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"3px 8px",borderRadius:4,fontFamily:F.mono,fontSize:9,cursor:"pointer"}}>← Roles</button>
          <div style={{fontFamily:F.display,fontSize:18,fontWeight:700,color:C.textBright,letterSpacing:2}}>⚗ STORMCROW</div>
          <div style={{background:`${role.color}18`,border:`1px solid ${role.color}44`,borderRadius:4,padding:"2px 8px",fontSize:9,fontFamily:F.mono,color:role.color}}>{role.emoji} {role.name}</div>
        </div>
        <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
          {/* Week */}
          <div style={{background:C.panel,borderRadius:6,padding:"4px 10px",fontFamily:F.mono,fontSize:10}}>
            <span style={{color:C.textDim}}>W</span><span style={{color:C.textBright,fontWeight:700}}>{week}</span>
            <span style={{color:C.textDim}}>/{role.weeks}</span>
          </div>
          {/* Cash */}
          <div style={{background:C.panel,borderRadius:6,padding:"4px 10px",fontFamily:F.mono,fontSize:10,color:cash<0?C.red:cash<role.budget*0.2?C.amber:C.green,fontWeight:700}}>
            {fmt$(cash)}{cash<0&&" ⚠"}
          </div>
          {/* Z-score */}
          <div style={{background:st.bg,border:`1px solid ${st.c}44`,borderRadius:6,padding:"4px 10px",fontFamily:F.mono,fontSize:10,color:st.c,fontWeight:700}}>
            ζ {z.toFixed(2)} {st.l}
          </div>
          {/* Strategy selector */}
          <select value={strategy} onChange={e=>setStrategy(e.target.value)}
            style={{background:C.panel2,border:`1px solid ${C.borderHi}`,color:STRATEGY_ORDERS[strategy]?.color||C.text,borderRadius:5,padding:"3px 7px",fontFamily:F.mono,fontSize:9,cursor:"pointer"}}>
            {Object.entries(STRATEGY_ORDERS).map(([id,s])=><option key={id} value={id}>{s.icon} {s.label}</option>)}
          </select>
          {/* Sim button */}
          <button onClick={()=>setShowSim(true)} style={{background:`${C.purple}18`,border:`1px solid ${C.purple}55`,color:C.purple,padding:"3px 9px",borderRadius:5,fontFamily:F.mono,fontSize:9,cursor:"pointer",fontWeight:700}}>🎛️ Simulate</button>
        </div>
      </div>

      {/* News ticker */}
      <NewsTicker items={newsItems}/>

      {/* Progress bar */}
      <div style={{height:2,background:C.border}}>
        <div style={{height:"100%",width:`${(week/role.weeks)*100}%`,background:`linear-gradient(90deg,${role.color},${C.teal})`,transition:"width 0.3s"}}/>
      </div>

      {/* Body */}
      <div style={{display:"grid",gridTemplateColumns:"240px 1fr 300px",gap:0,height:"calc(100vh - 70px)"}}>

        {/* LEFT PANEL — KPIs */}
        <div style={{background:C.surface,borderRight:`1px solid ${C.border}`,padding:"12px 10px",overflowY:"auto",display:"flex",flexDirection:"column",gap:10}}>
          {/* KPI grid */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7}}>
            {[
              {l:"Cash",v:fmt$(cash),c:cash<0?C.red:cash<role.budget*0.2?C.amber:C.green,sub:`${((cash/role.budget)*100).toFixed(0)}% of budget`},
              {l:"Z-Score",v:z.toFixed(2),c:st.c,sub:st.l},
              {l:"Crises Resolved",v:`${completedCrises}/${schedule.length}`,c:C.amber,sub:"events"},
              {l:"Grade",v:grade,c:gradeColor,sub:"RAPI index"},
            ].map(x=>(
              <div key={x.l} style={{background:C.panel,borderRadius:7,padding:"8px 10px"}}>
                <div style={{fontSize:7,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:3}}>{x.l}</div>
                <div style={{fontFamily:F.display,fontSize:20,color:x.c,fontWeight:700}}>{x.v}</div>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginTop:1}}>{x.sub}</div>
              </div>
            ))}
          </div>
          {/* Budget bar */}
          <div style={{background:C.panel,borderRadius:7,padding:"9px 11px"}}>
            <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:6}}>BUDGET UTILISATION</div>
            <div style={{height:7,background:C.border,borderRadius:4,overflow:"hidden",marginBottom:4}}>
              <div style={{height:"100%",width:`${cl(pct*100,0,100)}%`,background:pct>0.6?C.green:pct>0.3?C.amber:C.red,borderRadius:4,transition:"width 0.4s"}}/>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:8,fontFamily:F.mono,color:C.textDim}}>
              <span>{fmt$(cash)}</span><span>{fmt$(role.budget)}</span>
            </div>
            {cash<0&&<div style={{marginTop:5,fontSize:8,fontFamily:F.mono,color:C.red,fontWeight:700,animation:"blink 1s infinite"}}>⚠ CASH NEGATIVE — BANKRUPTCY RISK</div>}
          </div>
          {/* Next crisis */}
          {nextCrisis&&(
            <div style={{background:`${role.color}0C`,border:`1px solid ${role.color}30`,borderRadius:7,padding:"8px 11px"}}>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1,marginBottom:4}}>NEXT CRISIS</div>
              <div style={{fontFamily:F.mono,fontSize:10,color:role.color}}>
                {CRISES[nextCrisis.id]?.icon} {CRISES[nextCrisis.id]?.title}
              </div>
              <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,marginTop:2}}>Week {nextCrisis.w} — {nextCrisis.w-week}wk away</div>
            </div>
          )}
          {/* Inventory */}
          <div style={{background:C.panel,borderRadius:7,padding:"9px 11px"}}>
            <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:7}}>INVENTORY</div>
            {[{l:"Kegs",  v:Math.round(invRef.current.kegs),   rop:RECS.kegs.rop,    c:C.amber},
              {l:"Bottles",v:Math.round(invRef.current.bottles),rop:RECS.bottles.rop,  c:C.blue},
              {l:"Hops (kg)",v:Math.round(invRef.current.hops), rop:Math.round((PRODUCTS.kegs.demandMu*HOPS.kgPerKeg+PRODUCTS.bottles.demandMu*HOPS.kgPerBottle)*4), c:C.lime},
            ].map(x=>(
              <div key={x.l} style={{marginBottom:5}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:2}}>
                  <span style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>{x.l}</span>
                  <span style={{fontSize:10,fontFamily:F.mono,color:x.v<x.rop?C.red:x.c,fontWeight:700}}>{x.v}{x.v<x.rop&&" ⚠"}</span>
                </div>
                <div style={{height:4,background:C.border,borderRadius:2,overflow:"hidden"}}>
                  <div style={{height:"100%",width:`${cl(x.v/x.rop*100,0,100)}%`,background:x.v<x.rop?C.red:x.c,opacity:0.8}}/>
                </div>
                <div style={{fontSize:7,fontFamily:F.mono,color:C.textDim,marginTop:1}}>ROP={x.rop}</div>
              </div>
            ))}
          </div>
          {/* EOQ reference */}
          <div style={{background:C.panel,borderRadius:7,padding:"9px 11px"}}>
            <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:6}}>EOQ REFERENCE</div>
            {[{l:"Kegs EOQ",v:RECS.kegs.eoq,c:C.amber},{l:"Bottles EOQ",v:RECS.bottles.eoq,c:C.blue},{l:"Kegs SS(95%)",v:RECS.kegs.ss,c:C.amber},{l:"Bottles SS",v:RECS.bottles.ss,c:C.blue}].map(x=>(
              <div key={x.l} style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                <span style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{x.l}</span>
                <span style={{fontSize:9,fontFamily:F.mono,color:x.c,fontWeight:700}}>{x.v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* CENTRE — Map */}
        <div style={{display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <div style={{flex:1,padding:10,overflow:"hidden"}}>
            <GeoMap disruptedRoutes={disrupted} exportRoutes={exportRoutes}
              activeCrisisCity={activeCrisisCity} week={week} decisions={decisions}
              onCityClick={city=>setPopupCity(city)}/>
          </div>
          {/* City popup modal */}
          {popupCity&&(
            <div style={{position:"absolute",zIndex:200,bottom:80,right:320,background:C.panel,border:`1px solid ${popupCity.color||C.borderHi}`,borderRadius:10,padding:"12px 16px",minWidth:180,boxShadow:`0 4px 20px rgba(0,0,0,0.5)`}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:7}}>
                <div style={{display:"flex",gap:8,alignItems:"center"}}>
                  <span style={{fontSize:18}}>{popupCity.icon}</span>
                  <div>
                    <div style={{fontFamily:F.mono,fontSize:12,fontWeight:700,color:popupCity.color||C.textBright}}>{popupCity.label}</div>
                    <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim}}>{popupCity.role?.toUpperCase()}</div>
                  </div>
                </div>
                <button onClick={()=>setPopupCity(null)} style={{background:"none",border:"none",color:C.textDim,cursor:"pointer",fontSize:12,padding:0}}>✕</button>
              </div>
              {disrupted.includes(popupCity.id)&&(
                <div style={{background:C.redFaint,border:`1px solid ${C.red}44`,borderRadius:5,padding:"4px 8px",marginBottom:5,fontFamily:F.mono,fontSize:9,color:C.red}}>⚠ DISRUPTED</div>
              )}
              {popupCity.decision&&(
                <div style={{background:C.greenFaint,border:`1px solid ${C.green}44`,borderRadius:5,padding:"4px 8px",fontFamily:F.mono,fontSize:9,color:C.green}}>✓ {popupCity.decision.choice?.label}</div>
              )}
            </div>
          )}

          {/* Controls */}
          <div style={{borderTop:`1px solid ${C.border}`,padding:"8px 12px",background:C.surface,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
            {!running&&!paused&&!gameOver&&<button onClick={()=>setRunning(true)} style={{background:C.blueD,color:"#fff",border:"none",padding:"7px 18px",borderRadius:6,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:"pointer"}}>▶ Run</button>}
            {running&&<button onClick={()=>{setRunning(false);setPaused(true);}} style={{background:C.panel,color:C.amber,border:`1px solid ${C.amber}55`,padding:"7px 16px",borderRadius:6,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:"pointer"}}>⏸ Pause</button>}
            {paused&&!activeCrisis&&randomEvents.length===0&&<button onClick={()=>{setPaused(false);setRunning(true);}} style={{background:C.green,color:"#fff",border:"none",padding:"7px 18px",borderRadius:6,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:"pointer"}}>▶ Continue</button>}
            <div style={{fontSize:9,fontFamily:F.mono,color:C.textDim}}>
              {running&&"● Running"}{paused&&"⏸ Paused"}{gameOver&&"■ Ended"}
              {disrupted.length>0&&<span style={{color:C.orange,marginLeft:8}}>⚡ {disrupted.length} disruption(s)</span>}
            </div>
            {(gameOver||week>=role.weeks)&&(
              <button onClick={()=>setShowReport(true)} style={{background:`linear-gradient(135deg,${C.teal},${C.blue})`,color:"#fff",border:"none",padding:"7px 18px",borderRadius:6,fontFamily:F.mono,fontSize:11,fontWeight:700,cursor:"pointer",marginLeft:"auto"}}>📊 Full Report</button>
            )}
          </div>
        </div>

        {/* RIGHT PANEL — Decisions */}
        <div style={{background:C.surface,borderLeft:`1px solid ${C.border}`,display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <div style={{flex:1,padding:"10px 10px",overflowY:"auto",display:"flex",flexDirection:"column",gap:9}}>
            {randomEvents.length>0&&(
              <div>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.amber,letterSpacing:2,marginBottom:5,animation:"blink 1.5s infinite"}}>⚠ EVENTS REQUIRING RESPONSE</div>
                {randomEvents.map(ev=><RandomEventCard key={ev.id} event={ev} onAccept={handleRandomAccept} onDecline={handleRandomDecline}/>)}
              </div>
            )}
            {activeCrisis&&!resolved[activeCrisis.id]&&randomEvents.length===0&&(
              <CrisisCard crisis={activeCrisis} onDecision={handleCrisisDecision} cash={cash} z={z} role={role} week={week} roleWeeks={role.weeks}/>
            )}
            {!activeCrisis&&randomEvents.length===0&&(
              <div>
                <div style={{fontSize:8,fontFamily:F.mono,color:C.textDim,letterSpacing:1.5,marginBottom:7}}>DECISION LOG</div>
                {decisions.length===0&&<div style={{fontFamily:F.ui,fontSize:11,color:C.textDim,textAlign:"center",padding:"20px 0"}}>No decisions yet.<br/>Crises appear as simulation runs.</div>}
                {[...decisions].reverse().map((d,i)=>{
                  const c=CRISES[d.crisisId]; const opt=c?.options.find(o=>o.id===d.choiceId);
                  if(!c||!opt) return null;
                  return(
                    <div key={i} style={{background:C.panel2,border:`1px solid ${c.color||C.amber}2A`,borderRadius:7,padding:"7px 9px",marginBottom:5}}>
                      <div style={{display:"flex",gap:7,alignItems:"flex-start"}}>
                        <span style={{fontSize:14}}>{c.icon}</span>
                        <div style={{flex:1}}>
                          <div style={{display:"flex",justifyContent:"space-between"}}>
                            <div style={{fontFamily:F.mono,fontSize:9,fontWeight:700,color:C.text}}>{c.title}</div>
                            <div style={{fontSize:7,fontFamily:F.mono,color:C.textDim}}>W{d.week}</div>
                          </div>
                          <div style={{fontFamily:F.mono,fontSize:9,color:c.color||C.amber,marginTop:1}}>{opt.icon} {opt.label}</div>
                          <div style={{display:"flex",gap:4,marginTop:2}}>
                            <span style={{fontSize:7,fontFamily:F.mono,color:opt.cost>0?C.red:C.green,background:C.panel,padding:"1px 4px",borderRadius:2}}>{opt.cost===0?"Free":opt.cost>0?fmt$(opt.cost):"+"+fmt$(Math.abs(opt.cost))}</span>
                            <span style={{fontSize:7,fontFamily:F.mono,color:opt.zDelta>=0?C.green:C.red,background:C.panel,padding:"1px 4px",borderRadius:2}}>ζ {opt.zDelta>=0?"+":""}{opt.zDelta.toFixed(2)}</span>
                          </div>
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
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   § 13  ROLE SELECT  (all budgets $100k, adjustable weeks + risk)
═══════════════════════════════════════════════════════════════ */
function RoleSelect({ onSelect }) {
  const [hov,        setHov]       = useState(null);
  const [confirm,    setConfirm]   = useState(null);
  const [weeks,      setWeeks]     = useState(null); // null = use role default
  const [riskLevel,  setRiskLevel] = useState("medium");
  const [weeksAdj,   setWeeksAdj]  = useState(16);

  const selectRole = (r) => {
    setWeeksAdj(r.defaultWeeks);
    setConfirm(r);
  };

  const startGame = ()=>{
    const riskDef = RISK_LEVELS.find(r=>r.id===riskLevel)||RISK_LEVELS[1];
    const crisisCount = confirm.riskCrisisMap[riskLevel]||4;
    const schedule = buildCrisisSchedule(crisisCount, weeksAdj);
    const finalRole = {
      ...confirm,
      budget: BUDGET,
      weeks: weeksAdj,
      crisisSchedule: schedule,
      serviceLevel: riskDef.serviceLevel,
      eventRate: {low:0.10,medium:0.22,high:0.38,extreme:0.55}[riskLevel]||0.22,
      maxSimulEvents: {low:1,medium:2,high:3,extreme:4}[riskLevel]||2,
    };
    onSelect(finalRole);
  };

  return(
    <div style={{minHeight:"100vh",background:C.bg,color:C.text,fontFamily:F.ui,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:24}}>
      <style>{`*{box-sizing:border-box;}body{margin:0;}@keyframes fadeIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}`}</style>
      <div style={{maxWidth:860,width:"100%",animation:"fadeIn 0.5s ease"}}>
        <div style={{textAlign:"center",marginBottom:28}}>
          <div style={{fontFamily:F.display,fontSize:36,fontWeight:700,color:C.textBright,letterSpacing:4,marginBottom:5}}>⚗ STORMCROW BREWERY</div>
          <div style={{fontFamily:F.display,fontSize:18,color:C.textDim,letterSpacing:3,marginBottom:8}}>MBA SUPPLY CHAIN WAR ROOM</div>
          <div style={{fontFamily:F.mono,fontSize:9,color:C.textDim,letterSpacing:2}}>ALL ROLES START WITH ${(BUDGET/1000).toFixed(0)}K · SELECT ROLE, CONFIGURE DURATION AND RISK</div>
        </div>

        {/* Role cards */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:12,marginBottom:20}}>
          {ROLE_TEMPLATES.map(r=>{
            const isHov=hov===r.id;
            return(
              <div key={r.id} onMouseEnter={()=>setHov(r.id)} onMouseLeave={()=>setHov(null)} onClick={()=>selectRole(r)}
                style={{background:isHov?`${r.color}12`:C.panel,border:`2px solid ${isHov?r.color:C.border}`,borderRadius:12,padding:"16px 18px",cursor:"pointer",transition:"all 0.16s",transform:isHov?"translateY(-2px)":"none"}}>
                <div style={{display:"flex",gap:10,alignItems:"flex-start",marginBottom:10}}>
                  <span style={{fontSize:30}}>{r.emoji}</span>
                  <div style={{flex:1}}>
                    <div style={{fontFamily:F.display,fontSize:18,fontWeight:700,color:isHov?r.color:C.textBright,letterSpacing:1}}>{r.name}</div>
                    <div style={{fontSize:9,fontFamily:F.mono,color:r.color,letterSpacing:1,marginTop:1}}>{r.sub}</div>
                  </div>
                  <div style={{background:C.greenFaint,border:`1px solid ${C.green}44`,borderRadius:5,padding:"3px 9px",fontFamily:F.mono,fontSize:10,color:C.green,flexShrink:0}}>${(BUDGET/1000).toFixed(0)}k</div>
                </div>
                <div style={{fontFamily:F.ui,fontSize:10,color:C.textDim,lineHeight:1.6,marginBottom:10}}>{r.description}</div>
                <div style={{fontSize:9,fontFamily:F.mono,color:r.color,background:`${r.color}10`,border:`1px solid ${r.color}30`,borderRadius:5,padding:"4px 8px"}}>{r.badge}</div>
                <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:6,marginTop:10}}>
                  {["low","medium","high","extreme"].map(rl=>{
                    const rlDef=RISK_LEVELS.find(x=>x.id===rl);
                    const count=r.riskCrisisMap[rl];
                    return(
                      <div key={rl} style={{background:C.panel2,borderRadius:4,padding:"4px 6px",textAlign:"center"}}>
                        <div style={{fontSize:7,fontFamily:F.mono,color:C.textDim}}>{rlDef.icon} {rl}</div>
                        <div style={{fontSize:9,fontFamily:F.mono,color:C.text,marginTop:1}}>{count}×</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Config + confirm modal */}
      {confirm&&(
        <div style={{position:"fixed",inset:0,background:"rgba(2,4,8,0.90)",backdropFilter:"blur(5px)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:900,padding:16}}>
          <div style={{background:C.panel,border:`2px solid ${confirm.color}`,borderRadius:14,padding:"24px 28px",maxWidth:520,width:"100%",animation:"fadeIn 0.25s ease"}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:18}}>
              <div>
                <div style={{fontFamily:F.display,fontSize:22,color:confirm.color,letterSpacing:2}}>{confirm.emoji} {confirm.name.toUpperCase()}</div>
                <div style={{fontFamily:F.mono,fontSize:9,color:C.textDim,letterSpacing:1,marginTop:2}}>{confirm.sub}</div>
              </div>
              <button onClick={()=>setConfirm(null)} style={{background:"none",border:`1px solid ${C.border}`,color:C.textDim,padding:"4px 10px",borderRadius:5,fontFamily:F.mono,fontSize:10,cursor:"pointer"}}>← Back</button>
            </div>

            {/* Weeks slider */}
            <div style={{background:C.panel2,borderRadius:8,padding:"12px 14px",marginBottom:12}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:7}}>
                <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,letterSpacing:1}}>SIMULATION DURATION</div>
                <div style={{fontFamily:F.display,fontSize:20,color:confirm.color,fontWeight:700}}>{weeksAdj} <span style={{fontSize:11,fontFamily:F.mono}}>weeks</span></div>
              </div>
              <input type="range" min={8} max={52} step={2} value={weeksAdj} onChange={e=>setWeeksAdj(+e.target.value)}
                style={{width:"100%",accentColor:confirm.color,marginBottom:4}}/>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:8,fontFamily:F.mono,color:C.textDim}}>
                <span>8wk sprint</span><span>26wk half-year</span><span>52wk full year</span>
              </div>
            </div>

            {/* Risk appetite */}
            <div style={{background:C.panel2,borderRadius:8,padding:"12px 14px",marginBottom:16}}>
              <div style={{fontSize:10,fontFamily:F.mono,color:C.textDim,letterSpacing:1,marginBottom:9}}>RISK APPETITE</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:7}}>
                {RISK_LEVELS.map(rl=>{
                  const active=riskLevel===rl.id;
                  const count=confirm.riskCrisisMap[rl.id];
                  return(
                    <button key={rl.id} onClick={()=>setRiskLevel(rl.id)}
                      style={{background:active?`${confirm.color}18`:C.panel,border:`1.5px solid ${active?confirm.color:C.border}`,borderRadius:7,padding:"8px 6px",cursor:"pointer",textAlign:"center",transition:"all 0.12s"}}>
                      <div style={{fontSize:14,marginBottom:3}}>{rl.icon}</div>
                      <div style={{fontFamily:F.mono,fontSize:9,fontWeight:700,color:active?confirm.color:C.textDim}}>{rl.label}</div>
                      <div style={{fontFamily:F.mono,fontSize:10,color:active?confirm.color:C.text,marginTop:2}}>{count} crises</div>
                      <div style={{fontSize:7,fontFamily:F.mono,color:C.textDim,marginTop:2,lineHeight:1.3}}>{rl.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Summary */}
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:16}}>
              {[
                {l:"Budget",v:`$${(BUDGET/1000).toFixed(0)}k`,c:C.green},
                {l:"Weeks",v:weeksAdj,c:confirm.color},
                {l:"Crises",v:confirm.riskCrisisMap[riskLevel],c:RISK_LEVELS.find(r=>r.id===riskLevel)?.id==="extreme"?C.red:C.amber},
                {l:"Service Level",v:`${((RISK_LEVELS.find(r=>r.id===riskLevel)?.serviceLevel||0.95)*100).toFixed(0)}%`,c:C.blue},
              ].map(x=>(
                <div key={x.l} style={{background:C.panel2,borderRadius:6,padding:"8px",textAlign:"center"}}>
                  <div style={{fontFamily:F.mono,fontSize:16,fontWeight:700,color:x.c}}>{x.v}</div>
                  <div style={{fontSize:7,fontFamily:F.mono,color:C.textDim,marginTop:2}}>{x.l}</div>
                </div>
              ))}
            </div>

            <button onClick={startGame}
              style={{width:"100%",background:`linear-gradient(135deg,${confirm.color},${confirm.color}88)`,color:"#fff",border:"none",padding:"11px",borderRadius:8,fontFamily:F.mono,fontSize:13,fontWeight:700,cursor:"pointer",letterSpacing:1}}>
              ▶ START SIMULATION
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   § 14  ROOT
═══════════════════════════════════════════════════════════════ */
export default function App() {
  const [role, setRole] = useState(null);
  if (!role) return <RoleSelect onSelect={setRole}/>;
  return <Game key={role.id+role.weeks} role={role} onMenu={()=>setRole(null)}/>;
}

