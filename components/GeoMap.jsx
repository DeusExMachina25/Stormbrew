import React, { useState, useEffect } from "react";
import { C, F, cl } from "../constants/tokens";
import { MAP_W, MAP_H, CITIES, ROUTES } from "../constants/mapData";

export default function GeoMap({ activeRoutes, disruptedRoutes, selectedCity, onSelectCity, exportRoutes, flashCities, geoTension }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT(p => (p + 0.006) % 1), 50);
    return () => clearInterval(id);
  }, []);

  const getLerp = (pts, prog) => {
    const n = pts.length - 1;
    const seg = Math.min(Math.floor(prog * n), n - 1);
    const segT = prog * n - seg;
    return { x: pts[seg].x + (pts[seg + 1].x - pts[seg].x) * segT, y: pts[seg].y + (pts[seg + 1].y - pts[seg].y) * segT };
  };

  return (
    <div style={{ background: C.bg, borderRadius: 10, overflow: "hidden", border: `1px solid ${C.border}`, position: "relative" }}>
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} width="100%" style={{ display: "block" }}>
        <defs>
          <radialGradient id="bg1" cx="40%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#0F1E35" />
            <stop offset="100%" stopColor="#060A12" />
          </radialGradient>
          <filter id="glow"><feGaussianBlur stdDeviation="2.5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <filter id="glow2"><feGaussianBlur stdDeviation="1.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>
        <rect width={MAP_W} height={MAP_H} fill="url(#bg1)" />

        {/* Land masses */}
        <path d="M220,100 Q260,90 300,95 Q340,98 380,106 Q420,114 450,122 Q480,130 490,148 Q495,162 485,175 Q475,185 460,188 Q440,192 420,202 Q400,210 390,222 Q380,234 375,248 Q360,258 345,252 Q330,248 310,242 Q290,236 270,228 Q250,220 240,210 Q230,200 225,185 Q220,170 218,155 Q216,138 220,122 Q222,110 220,100Z" fill="#0D1E2E" opacity={0.9} />
        <path d="M188,168 Q210,163 225,173 Q235,185 230,200 Q225,215 210,220 Q195,222 183,212 Q173,202 176,186 Q179,173 188,168Z" fill="#0D1E2E" opacity={0.8} />
        <path d="M212,72 Q224,66 230,78 Q233,90 224,99 Q215,104 210,96 Q205,87 212,72Z" fill="#0D1E2E" opacity={0.7} />
        <path d="M280,38 Q300,30 316,42 Q322,54 310,66 Q296,74 284,68 Q272,62 276,48 Q278,42 280,38Z" fill="#0D1E2E" opacity={0.7} />
        <path d="M160,298 Q220,288 280,286 Q340,284 400,287 Q460,290 510,295 Q545,300 565,316 Q570,332 558,348 Q530,362 480,367 Q430,370 380,367 Q320,362 260,357 Q200,352 160,342 Q140,332 145,318 Q148,306 160,298Z" fill="#0C1C1A" opacity={0.9} />
        <path d="M478,252 Q520,242 555,248 Q590,254 612,275 Q628,293 622,315 Q616,334 598,344 Q578,352 558,349 Q538,346 518,334 Q498,322 486,308 Q474,294 474,275 Q474,262 478,252Z" fill="#0C1C1A" opacity={0.85} />
        <path d="M398,202 Q440,196 478,205 Q508,214 512,230 Q514,244 498,250 Q475,256 448,250 Q423,244 406,232 Q393,220 398,202Z" fill="#0D1E2E" opacity={0.85} />
        <path d="M428,318 Q462,312 482,318 Q498,324 500,342 Q500,360 480,367 Q458,372 436,367 Q415,360 413,343 Q410,326 428,318Z" fill="#0C1C1A" opacity={0.9} />
        <path d="M604,268 Q636,262 654,278 Q666,294 660,318 Q654,340 636,352 Q616,360 600,348 Q584,334 584,314 Q584,292 604,268Z" fill="#0C1C1A" opacity={0.85} />
        <path d="M700,330 Q726,322 744,334 Q752,348 740,362 Q724,372 706,366 Q690,358 692,344 Q694,334 700,330Z" fill="#0C1C1A" opacity={0.8} />
        <path d="M794,198 Q814,192 824,206 Q830,220 820,232 Q808,240 796,234 Q784,226 786,212 Q787,204 794,198Z" fill="#0C1C1A" opacity={0.8} />
        <path d="M746,220 Q780,214 800,228 Q812,242 806,258 Q796,270 778,268 Q756,264 746,250 Q738,238 746,220Z" fill="#0C1C1A" opacity={0.8} />
        <path d="M30,128 Q62,120 88,134 Q104,148 98,168 Q90,186 70,192 Q48,196 34,182 Q20,166 22,148 Q24,136 30,128Z" fill="#0D1E2E" opacity={0.8} />
        <path d="M88,308 Q120,300 138,318 Q150,334 144,358 Q136,380 116,388 Q94,392 80,376 Q64,358 66,336 Q68,316 88,308Z" fill="#0D1E2E" opacity={0.8} />

        {geoTension > 0.1 && <>
          <ellipse cx={490} cy={290} rx={130} ry={75} fill={C.red} opacity={geoTension / 100 * 0.12} />
          <ellipse cx={432} cy={345} rx={65} ry={45} fill={C.red} opacity={geoTension / 100 * 0.09} />
        </>}

        {[80, 155, 230, 305, 380, 455].map(y => <line key={y} x1={0} y1={y} x2={MAP_W} y2={y} stroke="#162030" strokeWidth={0.4} />)}
        {[80, 180, 280, 380, 480, 580, 680, 780, 880].map(x => <line key={x} x1={x} y1={0} x2={x} y2={MAP_H} stroke="#162030" strokeWidth={0.4} />)}

        {[["BELGIUM", 272, 126], ["GERMANY", 338, 132], ["SLOVENIA", 374, 196], ["TURKEY", 456, 226], ["EGYPT", 448, 360], ["N.AFRICA", 300, 320], ["UAE", 556, 320], ["INDIA", 630, 320], ["S.E. ASIA", 718, 380], ["JAPAN", 808, 248], ["CHINA", 774, 268], ["N. AMERICA", 65, 160], ["S. AMERICA", 110, 360]].map(([l, x, y]) => (
          <text key={l} x={x} y={y} fill="#1E3040" fontSize="8" fontFamily={F.mono} textAnchor="middle" letterSpacing="1.2">{l}</text>
        ))}
        {[["NORTH SEA", 268, 80], ["MEDITERRANEAN", 360, 285], ["RED SEA", 510, 368], ["INDIAN OCEAN", 660, 420], ["ATLANTIC", 160, 230], ["PACIFIC", 860, 340]].map(([l, x, y]) => (
          <text key={l} x={x} y={y} fill="#122030" fontSize="7" fontFamily={F.mono} textAnchor="middle" fontStyle="italic">{l}</text>
        ))}

        {ROUTES.map(r => {
          const isActive = activeRoutes.includes(r.id);
          const isDisrupted = disruptedRoutes.includes(r.id);
          const isExport = r.optional;
          if (isExport && !exportRoutes.includes(r.id)) return null;
          const pts = r.via;
          const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
          const col = isDisrupted ? C.red : r.color;
          const speeds = { hops: 0.22, kegs: 0.45, bottles: 0.7 };
          const sp = speeds[r.id] || 0.12;
          const prog = (t * sp) % 1;
          const pos = pts.length > 1 ? getLerp(pts, prog) : null;
          return (
            <g key={r.id}>
              <path d={d} fill="none" stroke={col} strokeWidth={isDisrupted ? 6 : 4} opacity={isDisrupted ? 0.18 : 0.07} strokeLinecap="round" />
              <path d={d} fill="none" stroke={col} strokeWidth={isDisrupted ? 1.5 : 1.2} strokeDasharray={isDisrupted ? "5,4" : "none"} opacity={isDisrupted ? 0.9 : 0.6} strokeLinecap="round" />
              {isActive && !isDisrupted && pos && (
                <g>
                  <circle cx={pos.x} cy={pos.y} r={4.5} fill={col} opacity={0.2} />
                  <circle cx={pos.x} cy={pos.y} r={2.5} fill={col} opacity={0.95} />
                </g>
              )}
              {isDisrupted && (() => {
                const mid = getLerp(pts, 0.5);
                const pulse = (Math.sin(t * Math.PI * 8) + 1) / 2;
                return <circle cx={mid.x} cy={mid.y} r={5 + pulse * 5} fill={C.red} opacity={0.15 + pulse * 0.2} />;
              })()}
            </g>
          );
        })}

        {Object.values(CITIES).map(city => {
          const isSel = selectedCity === city.id;
          const isFlash = flashCities.includes(city.id);
          const pulse = (Math.sin(t * Math.PI * 6) + 1) / 2;
          const r = city.role === "brewery" ? 9 : city.role === "buyer" || city.role === "hub" ? 7 : 5.5;
          return (
            <g key={city.id} style={{ cursor: "pointer" }} onClick={() => onSelectCity(isSel ? null : city.id)}>
              {isFlash && <circle cx={city.x} cy={city.y} r={r + 10 + pulse * 8} fill={C.red} opacity={0.12 + pulse * 0.1} />}
              {isSel && <circle cx={city.x} cy={city.y} r={r + 8} fill="none" stroke={C.blue} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.85} />}
              <circle cx={city.x} cy={city.y} r={r + 9} fill={isFlash ? C.red : city.color} opacity={0.07} />
              <circle cx={city.x} cy={city.y} r={r} fill={isFlash ? C.red : city.color} opacity={0.92} filter="url(#glow2)" />
              <text x={city.x} y={city.y + 1} textAnchor="middle" fontSize={city.role === "brewery" ? 10 : 8} dominantBaseline="middle">{city.icon}</text>
              <text x={city.x} y={city.y - (r + 6)} textAnchor="middle" fill={isSel ? C.blue : city.color} fontSize={city.role === "brewery" ? "9" : "7.5"} fontFamily={F.mono} fontWeight="600">{city.name}</text>
              {(city.role === "buyer" || city.role === "hub") && exportRoutes.some(er => er.includes(city.id.replace("export_", ""))) && (
                <text x={city.x} y={city.y + (r + 14)} textAnchor="middle" fill={city.color} fontSize="6.5" fontFamily={F.mono} opacity={0.9}>ACTIVE</text>
              )}
            </g>
          );
        })}

        {/* Legend */}
        <rect x={8} y={MAP_H - 70} width={148} height={64} rx={4} fill="#050810" opacity={0.9} />
        {[{ c: C.hopGreen, l: "Hops" }, { c: C.kegBlue, l: "Kegs" }, { c: C.bottleAmber, l: "Bottles" }, { c: C.yellow, l: "Export (EU/ME)" }, { c: C.cyan, l: "Export (Asia/Americas)" }, { c: C.red, l: "Disrupted" }].map(({ c, l }, i) => (
          <g key={l} transform={`translate(14,${MAP_H - 62 + i * 10})`}>
            <line x1={0} y1={4} x2={14} y2={4} stroke={c} strokeWidth={2} />
            <text x={18} y={8} fill={C.textDim} fontSize="7.5" fontFamily={F.mono}>{l}</text>
          </g>
        ))}

        {geoTension > 30 && (
          <g transform={`translate(${MAP_W - 112},8)`}>
            <rect width={106} height={24} rx={4} fill="#150808" opacity={0.9} />
            <text x={6} y={10} fill={C.red} fontSize="7" fontFamily={F.mono}>⚠ GEO TENSION</text>
            <rect x={6} y={14} width={90} height={5} rx={2} fill="#300A0A" />
            <rect x={6} y={14} width={90 * geoTension / 100} height={5} rx={2} fill={C.red} opacity={0.8} />
          </g>
        )}
      </svg>
    </div>
  );
}
