import React, { useState, useEffect } from "react";
import { C, F } from "../constants/tokens";

export default function NewsTicker({ items }) {
  const [idx, setIdx] = useState(0);
  const [fade, setFade] = useState(true);
  useEffect(() => {
    const id = setInterval(() => {
      setFade(false);
      setTimeout(() => { setIdx(i => (i + 1) % items.length); setFade(true); }, 400);
    }, 4000);
    return () => clearInterval(id);
  }, [items]);
  return (
    <div style={{ background: C.panel2, borderBottom: `1px solid ${C.border}`, padding: "5px 20px", display: "flex", alignItems: "center", gap: 12, overflow: "hidden" }}>
      <div style={{ fontSize: 9, fontFamily: F.mono, color: C.blue, letterSpacing: 2, flexShrink: 0, fontWeight: 700 }}>LIVE</div>
      <div style={{ width: 1, height: 12, background: C.border }} />
      <div style={{ fontSize: 10, fontFamily: F.mono, color: C.textDim, transition: "opacity 0.4s", opacity: fade ? 1 : 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{items[idx]}</div>
    </div>
  );
}
