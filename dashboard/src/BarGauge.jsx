/* Linear telemetry bar gauge */
export default function BarGauge({ label, value, min, max, unit, renk = "#f59e0b", uyariEsigi, uyariAlti }) {
  const safeVal = value ?? min;
  const pct = Math.min(Math.max((safeVal - min) / (max - min), 0), 1) * 100;
  const hasAlert = uyariAlti
    ? uyariEsigi != null && safeVal <= uyariEsigi
    : uyariEsigi != null && safeVal >= uyariEsigi;
  const barColor = hasAlert ? "#ef4444" : renk;

  return (
    <div style={{ minWidth: "130px", flex: "1 1 130px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "6px" }}>
        <span style={{ color: "#8b94a3", fontSize: "12px" }}>{label}</span>
        <span className="mono" style={{ color: hasAlert ? "#ef4444" : "#e6e9ef", fontSize: "13px", fontWeight: 600 }}>
          {safeVal} <span style={{ color: "#555d6b", fontSize: "11px" }}>{unit}</span>
        </span>
      </div>
      <div style={{ background: "#1f242c", height: "6px", borderRadius: "2px", overflow: "hidden" }}>
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: barColor,
            transition: "width 80ms linear",
          }}
        />
      </div>
    </div>
  );
}
